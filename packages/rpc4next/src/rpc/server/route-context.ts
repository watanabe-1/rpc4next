import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import type { ContentType } from "../lib/content-type-types";
import { normalizeResponseHeaders } from "../lib/headers";
import type { HttpStatusCode, RedirectionHttpStatusCode } from "../lib/http-status-code-types";
import { searchParamsToObject } from "../lib/search-params";
import { createRpcErrorEnvelopeFromCatalog, defineRpcErrors, getRpcErrorStatus } from "./error";
import type { DefaultRpcErrorCatalog, DefineRpcErrors, RpcErrorCatalog } from "./error";
import type { ValidationSchema } from "./route-types";
import type {
  Params,
  Query,
  ResponseHelpers,
  RouteContext,
  TypedBodyResponse,
  TypedNextResponse,
  TypedResponseInit,
} from "./types";

type ResponseHelperKind = "body" | "json" | "text" | "redirect";

type ResponseHelperMetadata = {
  kind: ResponseHelperKind;
  inferredContentType?: string | null;
  payload?: unknown;
};

const responseHelperMetadataSymbol = Symbol.for("rpc4next.response.helper.metadata");

const attachResponseHelperMetadata = <TResponse extends TypedNextResponse, TPayload = unknown>(
  response: TResponse,
  metadata: ResponseHelperMetadata & { payload?: TPayload },
) => {
  Object.defineProperty(response, responseHelperMetadataSymbol, {
    configurable: true,
    enumerable: false,
    value: metadata,
    writable: true,
  });

  return response;
};

export const getResponseHelperMetadata = (value: unknown): ResponseHelperMetadata | undefined => {
  if (!(value instanceof Response)) {
    return undefined;
  }

  return (
    value as Response & {
      [responseHelperMetadataSymbol]?: ResponseHelperMetadata;
    }
  )[responseHelperMetadataSymbol];
};

const isHttpStatusCode = (value: unknown): value is HttpStatusCode => {
  return typeof value === "number" && !Number.isNaN(value);
};

const resolvedHeaders = (
  init?: HttpStatusCode | TypedResponseInit<HttpStatusCode, ContentType>,
): (ResponseInit & { headers?: Headers }) | undefined => {
  if (!init) return init;

  if (isHttpStatusCode(init)) {
    return { status: init };
  }

  const headers = normalizeResponseHeaders(init.headers ?? init.headersInit);

  const { headers: _headers, headersInit: _headersInit, ...initWithoutHeaders } = init;

  const resolvedInit = {
    ...initWithoutHeaders,
    headers,
  };

  return resolvedInit;
};

export const createResponseHelpers = <
  TJson = unknown,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
>(
  errorCatalog?: TErrorCatalog,
): ResponseHelpers<TJson, DefineRpcErrors<TErrorCatalog>> => {
  const resolvedErrorCatalog = defineRpcErrors((errorCatalog ?? {}) as TErrorCatalog);

  return {
    body: (<
      TData extends BodyInit | null,
      TContentType extends ContentType,
      TStatus extends HttpStatusCode = 200,
    >(
      data: TData,
      init?: TStatus | TypedResponseInit<TStatus, TContentType>,
    ) => {
      const resolvedInit = resolvedHeaders(init);
      const response = new NextResponse<TData>(data, resolvedInit) as TypedBodyResponse<
        TData,
        TStatus,
        TContentType
      >;

      return attachResponseHelperMetadata(response, {
        kind: "body",
        payload: data,
        inferredContentType: resolvedInit?.headers?.has("content-type")
          ? null
          : response.headers.get("content-type"),
      });
    }) as ResponseHelpers<TJson>["body"],

    json: (<TData, TStatus extends HttpStatusCode = 200>(
      data: TData,
      init?: TStatus | TypedResponseInit<TStatus, "application/json">,
    ) =>
      attachResponseHelperMetadata(
        NextResponse.json<TData>(data, resolvedHeaders(init)) as TypedNextResponse<
          TData,
          TStatus,
          "application/json"
        >,
        {
          kind: "json",
          payload: data,
        },
      )) as ResponseHelpers<TJson>["json"],

    text: (<TData extends string, TStatus extends HttpStatusCode = 200>(
      data: TData,
      init?: TStatus | TypedResponseInit<TStatus, "text/plain">,
    ) => {
      const resolvedInit = resolvedHeaders(init);
      const headers = new Headers(resolvedInit?.headers);
      headers.set("Content-Type", "text/plain");

      return attachResponseHelperMetadata(
        new NextResponse<TData>(data, {
          ...resolvedInit,
          headers,
        }) as TypedNextResponse<TData, TStatus, "text/plain">,
        {
          kind: "text",
          payload: data,
        },
      );
    }) as ResponseHelpers<TJson>["text"],

    redirect: (<TStatus extends RedirectionHttpStatusCode = 307>(
      url: string,
      init?: TStatus | TypedResponseInit<TStatus, "">,
    ) => {
      const resolvedInit = isHttpStatusCode(init) ? init : resolvedHeaders(init);

      return attachResponseHelperMetadata(
        NextResponse.redirect(url, resolvedInit) as TypedNextResponse<undefined, TStatus, "">,
        {
          kind: "redirect",
        },
      );
    }) as ResponseHelpers<TJson>["redirect"],

    error: ((code, init) => {
      const payload = createRpcErrorEnvelopeFromCatalog(resolvedErrorCatalog, code, init);

      return attachResponseHelperMetadata(
        NextResponse.json(payload, {
          status: getRpcErrorStatus(resolvedErrorCatalog, code),
        }) as ReturnType<ResponseHelpers<TJson, DefineRpcErrors<TErrorCatalog>>["error"]>,
        {
          kind: "json",
          payload,
        },
      );
    }) as ResponseHelpers<TJson, DefineRpcErrors<TErrorCatalog>>["error"],
  };
};

export const createRouteContext = <
  TParams extends Params,
  TQuery extends Query,
  TValidationSchema extends ValidationSchema,
>(
  req: NextRequest,
  segmentData: { params: Promise<TParams> },
): RouteContext<TParams, TQuery, TValidationSchema> => {
  const responseHelpers = createResponseHelpers();
  let query: TQuery | undefined;

  return {
    req: Object.assign(req, {
      query: () => {
        query ??= searchParamsToObject<TQuery>(req.nextUrl.searchParams);

        return query;
      },
      params: () => segmentData.params,
    }),
    ...responseHelpers,
  };
};
