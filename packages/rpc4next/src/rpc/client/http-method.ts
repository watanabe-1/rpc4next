import type { ContentType } from "../lib/content-type-types";
import { normalizeHeaders } from "../lib/headers";
import { deepMerge } from "./client-utils";
import type {
  JsonBodyOptions,
  PathParamsInput,
  RequestHeadersOptions,
  RpcClientCreationOptions,
  RpcClientOptions,
  TypedRequestInit,
  UrlOptions,
} from "./types";
import { createUrl } from "./url";

/** Local, non-breaking extension for future body shapes */
type ExtendedBodyOptions = JsonBodyOptions & {
  text?: string;
  formData?: FormData;
  urlencoded?: URLSearchParams;
  raw?: BodyInit;
};

/** Remove headers/headersInit from a RequestInit-like object (typed, no any). */
const stripHeaders = (
  init?: TypedRequestInit,
): Omit<TypedRequestInit, "headers" | "headersInit"> => {
  if (!init) return {};
  const { headers: _h, headersInit: _hi, ...rest } = init;

  return rest;
};

/** Whether the user already set Content-Type (case-insensitive). */
const hasUserContentType = (h: Record<string, string>): boolean => {
  // normalizeHeaders lowercases keys, but be defensive:
  if ("content-type" in h) return true;

  return Object.keys(h).some((k) => k.toLowerCase() === "content-type");
};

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

const omitCookieHeader = (headers: Record<string, string>) => {
  const { cookie: _cookie, ...headersWithoutCookie } = headers;

  return headersWithoutCookie;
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

/**
 * Build a typed HTTP method invoker.
 *
 * - Header precedence: default < options.init < methodParam.requestHeaders
 * - Do NOT override user-specified `content-type`.
 * - Merge cookies into a Cookie header outside the browser; browsers send real cookies via fetch
 *   credentials and reject script-authored Cookie headers.
 * - Never attach a body for GET/HEAD.
 * - Provide basic body-shape inference (json/text/formData/urlencoded) while keeping current types
 *   compatible.
 */
export const httpMethod = (
  key: string,
  paths: string[],
  params: PathParamsInput,
  dynamicKeys: string[],
  defaultOptions: RpcClientCreationOptions,
) => {
  const method = key.replace(/^\$/, "").toUpperCase();
  const buildUrl = createUrl(paths, params, dynamicKeys);
  const defaultInit = defaultOptions.init;
  const defaultInitWithoutHeaders = stripHeaders(defaultInit);
  const defaultHeaders = normalizeHeaders(defaultInit?.headers ?? defaultInit?.headersInit);

  return (
    methodParam?: {
      url?: UrlOptions;
      body?: ExtendedBodyOptions;
      requestHeaders?: RequestHeadersOptions;
    },
    options?: RpcClientOptions,
  ) => {
    return (async () => {
      // Build URL (path + query from url options)
      const urlObj = buildUrl(methodParam?.url);

      // Select fetch implementation
      const providedFetch = options?.fetch ?? defaultOptions.fetch;
      const customFetch = providedFetch ?? fetch;

      // --- Merge headers (default < options.init < methodParam.requestHeaders)
      const innerInit = options?.init;

      const innerHeaders = normalizeHeaders(innerInit?.headers ?? innerInit?.headersInit);
      const methodParamHeaderEntries = Object.entries(
        (methodParam?.requestHeaders?.headers as Record<string, string | undefined>) ?? {},
      ).filter((entry): entry is [string, string] => entry[1] !== undefined);
      const methodParamHeaders = normalizeHeaders(Object.fromEntries(methodParamHeaderEntries));

      // Start from low precedence and overlay higher precedence
      const mergedHeaders: Record<string, string> = {
        ...defaultHeaders,
        ...innerHeaders,
        ...methodParamHeaders,
      };

      const headersWithCookies = (() => {
        if (defaultOptions.cookieMode === "explicit" && isBrowserRuntime()) {
          throw new Error(
            'cookieMode "explicit" is not supported in browser runtimes; use "managed".',
          );
        }

        if (defaultOptions.cookieMode !== "explicit") {
          if (methodParam?.requestHeaders?.cookies !== undefined) {
            throw new TypeError(
              'Cookie arguments are not supported in "managed" mode; remove them or use cookieMode: "explicit" on the server.',
            );
          }

          return isBrowserRuntime() && !providedFetch
            ? omitCookieHeader(mergedHeaders)
            : mergedHeaders;
        }

        // ---- Cookies: merge (existing cookie header + methodParam cookies map)
        const existingCookie = mergedHeaders.cookie;
        const methodParamCookies = methodParam?.requestHeaders?.cookies;
        if (!methodParamCookies || Object.keys(methodParamCookies).length === 0) {
          return mergedHeaders;
        }

        const cookieFromMap = Object.entries(methodParamCookies)
          .filter(([, value]) => value !== undefined)
          .map(serializeCookiePair)
          .join("; ");

        if (!cookieFromMap) return mergedHeaders;

        return {
          ...mergedHeaders,
          cookie: existingCookie ? `${existingCookie}; ${cookieFromMap}` : cookieFromMap,
        };
      })();

      // --- Body & content-type inference
      let bodyInit: BodyInit | undefined;
      let inferredContentType: ContentType | undefined;

      const b = methodParam?.body;

      if (b?.json !== undefined) {
        bodyInit = JSON.stringify(b.json);
        inferredContentType = "application/json";
      } else if (typeof b?.text === "string") {
        bodyInit = b.text;
        inferredContentType = "text/plain; charset=utf-8";
      } else if (b?.formData instanceof FormData) {
        bodyInit = b.formData; // boundary is auto-generated; do not set Content-Type explicitly
        inferredContentType = undefined;
      } else if (b?.urlencoded instanceof URLSearchParams) {
        bodyInit = b.urlencoded;
        inferredContentType = "application/x-www-form-urlencoded; charset=UTF-8";
      } else if (b?.raw !== undefined) {
        bodyInit = b.raw;
        inferredContentType = undefined;
      }

      // Do not attach a body to GET or HEAD requests
      if (method === "GET" || method === "HEAD") {
        bodyInit = undefined;
      }

      // Only set Content-Type when the user hasn't specified one
      if (!hasUserContentType(headersWithCookies) && bodyInit && inferredContentType) {
        headersWithCookies["content-type"] = inferredContentType;
      }

      // --- Build final init
      const mergedInit: TypedRequestInit = deepMerge(
        defaultInitWithoutHeaders,
        stripHeaders(innerInit),
      );
      mergedInit.method = method;

      if (method === "GET" || method === "HEAD") {
        delete mergedInit.body;
      }

      if (Object.keys(headersWithCookies).length > 0) {
        mergedInit.headers = headersWithCookies;
      }
      if (bodyInit !== undefined) {
        mergedInit.body = bodyInit;
      }

      // ---- Fetch with helpful error surface
      try {
        return await customFetch(urlObj.path, mergedInit);
      } catch (err) {
        if (
          (typeof err === "object" && err !== null && "name" in err && err.name === "AbortError") ||
          (mergedInit.signal?.aborted && err === mergedInit.signal.reason)
        ) {
          throw err;
        }

        // Surface method and URL for easier debugging
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`[httpMethod] ${method} ${urlObj.path} failed: ${msg}`, {
          cause: err,
        });
      }
    })();
  };
};
