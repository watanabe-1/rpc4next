import { createRpcClient, type TypedRpcResponse } from "rpc4next/client";
import type { ContentType, HttpStatusCode } from "rpc4next/server";

import type { PathStructure } from "../generated/rpc";

export const baseUrl = "http://127.0.0.1:3000";

export const client = createRpcClient<PathStructure>(baseUrl, {
  cookieMode: "explicit",
  fetch: async () =>
    new Response("{}", {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
});

export type SearchPageQuery = {
  q?: string | string[] | undefined;
};
export type NativePageQuery = {
  term?: string | string[] | undefined;
  page?: string | undefined;
};
export type InferredPageQuery = {
  foo?: string | undefined;
};
export type NativeRouteQuery = {
  filter?: string | undefined;
};
export type ExpectTrue<T extends true> = T;
export type ResponseJson<TResponse> = TResponse extends { json: () => Promise<infer TJson> }
  ? TJson
  : never;
export type ResponseStatus<TResponse> = TResponse extends { readonly status: infer TStatus }
  ? TStatus
  : never;
export type HasJsonVariant<TResponse, TJson> = [Extract<ResponseJson<TResponse>, TJson>] extends [
  never,
]
  ? false
  : true;
export type HasStatus<TResponse, TStatus extends HttpStatusCode> =
  TStatus extends ResponseStatus<TResponse> ? true : false;
export type HasVariant<TUnion, TVariant> = [Extract<TUnion, TVariant>] extends [never]
  ? false
  : true;
export type HasResponseVariant<
  TResponse,
  TJson,
  TStatus extends HttpStatusCode,
  TContentType extends ContentType = "application/json",
> = HasVariant<TResponse, TypedRpcResponse<TJson, TStatus, TContentType>>;
export type IncludePostsQuery = {
  includePosts?: "true" | "false" | undefined;
};
export type IncludeDraftsQuery = {
  includeDrafts?: "true" | "false" | undefined;
};
export type SharedProcedureOnErrorResponse = TypedRpcResponse<
  {
    error: {
      code: "INTERNAL_SERVER_ERROR";
      message: string;
      details?: unknown;
    };
  },
  500,
  "application/json"
>;
export type SharedProcedureValidationErrorResponse = TypedRpcResponse<
  unknown,
  400,
  "application/json"
>;
