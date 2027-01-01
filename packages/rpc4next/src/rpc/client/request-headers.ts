import { normalizeHeaders } from "../lib/headers";
import type { RequestHeadersOptions, RpcClientCreationOptions } from "./types";

const isBrowserRuntime = () => {
  if (typeof window !== "undefined" && typeof document !== "undefined") return true;
  const worker = globalThis as typeof globalThis & {
    WorkerGlobalScope?: new (...args: never[]) => object;
    self?: { navigator?: { product?: string } };
  };

  // Browser WorkerNavigator.product is "Gecko"; server worker scopes may also expose
  // WorkerGlobalScope without implementing the browser's WorkerNavigator.
  return (
    typeof worker.WorkerGlobalScope === "function" &&
    worker.self instanceof worker.WorkerGlobalScope &&
    worker.self.navigator?.product === "Gecko"
  );
};

const cookieNamePattern = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const cookieValuePattern = /^[\u0021\u0023-\u002B\u002D-\u003A\u003C-\u005B\u005D-\u007E]*$/;

const serializeCookiePair = ([name, rawValue]: [string, unknown]) => {
  const value = String(rawValue);

  if (!cookieNamePattern.test(name)) {
    throw new TypeError(`Invalid cookie name: ${name}`);
  }
  if (!cookieValuePattern.test(value)) {
    throw new TypeError(`Invalid cookie value for "${name}".`);
  }

  return `${name}=${value}`;
};

/** Apply typed request headers last, without overriding defaults with omitted values. */
export const buildRequestHeaders = (
  defaults: Record<string, string>,
  overrides: Record<string, string>,
  requestHeaders: RequestHeadersOptions | undefined,
  cookieMode: RpcClientCreationOptions["cookieMode"],
  providedFetch: typeof fetch | undefined,
) => {
  const entries = Object.entries(
    (requestHeaders?.headers as Record<string, string | undefined>) ?? {},
  ).filter((entry): entry is [string, string] => entry[1] !== undefined);
  const headers = { ...defaults, ...overrides, ...normalizeHeaders(entries) };

  if (cookieMode !== "explicit") {
    if (requestHeaders?.cookies !== undefined) {
      throw new TypeError(
        'Cookie arguments are not supported in "managed" mode; remove them or use cookieMode: "explicit" on the server.',
      );
    }
    // Native browser fetch manages cookies. Custom transports may consume the header.
    if (!providedFetch && isBrowserRuntime()) delete headers.cookie;

    return headers;
  }

  if (isBrowserRuntime()) {
    throw new Error('cookieMode "explicit" is not supported in browser runtimes; use "managed".');
  }

  const cookies = Object.entries(requestHeaders?.cookies ?? {})
    .filter(([, value]) => value !== undefined)
    .map(serializeCookiePair)
    .join("; ");

  if (cookies) {
    headers.cookie = headers.cookie ? `${headers.cookie}; ${cookies}` : cookies;
  }

  return headers;
};
