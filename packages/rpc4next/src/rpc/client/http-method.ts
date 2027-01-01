import type { ContentType } from "../lib/content-type-types";
import { normalizeHeaders } from "../lib/headers";
import { deepMerge } from "./client-utils";
import { buildRequestHeaders } from "./request-headers";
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

const splitInit = (input?: TypedRequestInit) => {
  const { headers, headersInit, ...init } = input ?? {};

  return { init, headers: normalizeHeaders(headers ?? headersInit) };
};

const serializeBody = (
  body?: ExtendedBodyOptions,
): { value?: BodyInit; contentType?: ContentType } => {
  if (body?.json !== undefined) {
    return { value: JSON.stringify(body.json), contentType: "application/json" };
  }
  if (typeof body?.text === "string") {
    return { value: body.text, contentType: "text/plain; charset=utf-8" };
  }
  if (body?.formData instanceof FormData) {
    // Fetch supplies the multipart boundary.
    return { value: body.formData };
  }
  if (body?.urlencoded instanceof URLSearchParams) {
    return {
      value: body.urlencoded,
      contentType: "application/x-www-form-urlencoded; charset=UTF-8",
    };
  }

  return { value: body?.raw };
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
  const defaults = splitInit(defaultOptions.init);

  return async (
    methodParam?: {
      url?: UrlOptions;
      body?: ExtendedBodyOptions;
      requestHeaders?: RequestHeadersOptions;
    },
    options?: RpcClientOptions,
  ) => {
    const { path } = buildUrl(methodParam?.url);
    const providedFetch = options?.fetch ?? defaultOptions.fetch;
    const send = providedFetch ?? fetch;
    const overrides = splitInit(options?.init);
    const headers = buildRequestHeaders(
      defaults.headers,
      overrides.headers,
      methodParam?.requestHeaders,
      defaultOptions.cookieMode,
      providedFetch,
    );
    const body = serializeBody(methodParam?.body);
    const init: TypedRequestInit = deepMerge(defaults.init, overrides.init);
    init.method = method;

    if (method === "GET" || method === "HEAD") {
      delete init.body;
    } else if (body.value !== undefined) {
      init.body = body.value;
      if (body.value && body.contentType && !("content-type" in headers)) {
        headers["content-type"] = body.contentType;
      }
    }

    if (Object.keys(headers).length) init.headers = headers;

    try {
      return await send(path, init);
    } catch (err) {
      if (
        (typeof err === "object" && err !== null && "name" in err && err.name === "AbortError") ||
        (init.signal?.aborted && err === init.signal.reason)
      ) {
        throw err;
      }

      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`[httpMethod] ${method} ${path} failed: ${msg}`, { cause: err });
    }
  };
};
