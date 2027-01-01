import type { ContentType } from "../lib/content-type-types";
import type { SuccessfulHttpStatusCode } from "../lib/http-status-code-types";
import type { JsonMediaType, NormalizeMediaType } from "../lib/media-type-types";
import type { RpcResponseMetadata } from "../lib/response-types";
import type { RpcErrorEnvelope } from "../server/error";

// Use status metadata when available, falling back to literal Response.ok branches.
type ResponseByOk<TResponse, TOk extends boolean> =
  TResponse extends RpcResponseMetadata<unknown, infer TStatus, ContentType>
    ? TStatus extends SuccessfulHttpStatusCode
      ? TOk extends true
        ? TResponse
        : never
      : TOk extends false
        ? TResponse
        : never
    : Extract<TResponse, { readonly ok: TOk }>;

type RpcResponseSource<TMethodOrResponsePromise> = TMethodOrResponsePromise extends {
  (...args: infer _TArgs): infer TResponsePromise;
}
  ? Awaited<TResponsePromise>
  : Awaited<TMethodOrResponsePromise>;

type XmlContentType = "application/xml" | `application/${string}+xml`;
type YamlContentType = "application/yaml" | "application/x-yaml" | `application/${string}+yaml`;
type TextContentType = `text/${string}` | XmlContentType | YamlContentType;
type FormDataContentType = "multipart/form-data" | "application/x-www-form-urlencoded";
type NoBodyStatus = 101 | 204 | 205 | 304;

type ParsedPayload<TResponse> = TResponse extends RpcResponseMetadata<
  infer TData,
  infer TStatus,
  infer TContentType
> & {
  json: () => Promise<infer TJson>;
}
  ? TStatus extends NoBodyStatus
    ? undefined
    : ParsedPayloadByContentType<TData, TContentType, TJson>
  : TResponse extends { json: () => Promise<infer TPayload> }
    ? TPayload
    : never;

type ParsedPayloadByContentType<
  TData,
  TContentType extends ContentType,
  TJson,
> = TContentType extends unknown
  ? NormalizeMediaType<TContentType> extends JsonMediaType
    ? TJson
    : NormalizeMediaType<TContentType> extends TextContentType
      ? TData extends string
        ? TData
        : string
      : NormalizeMediaType<TContentType> extends FormDataContentType
        ? FormData
        : Blob
  : never;

// A single handler return type can carry both success and error statuses.
type NarrowStatus<TStatus, TOk extends boolean> = TOk extends true
  ? Extract<TStatus, SuccessfulHttpStatusCode>
  : Exclude<TStatus, SuccessfulHttpStatusCode>;

type GroupedResponse<TResponse, TOk extends boolean> =
  TResponse extends RpcResponseMetadata<infer TData, infer TStatus, infer TContentType>
    ? [NarrowStatus<TStatus, TOk>] extends [never]
      ? never
      : [TStatus] extends [NarrowStatus<TStatus, TOk>]
        ? TResponse
        : TResponse &
            RpcResponseMetadata<TData, NarrowStatus<TStatus, TOk>, TContentType> & {
              readonly status: NarrowStatus<TStatus, TOk>;
              readonly ok: TOk;
            }
    : TResponse extends { readonly ok: boolean }
      ? TOk extends true
        ? Exclude<TResponse, { readonly ok: false }>
        : Extract<TResponse, { readonly ok: false }>
      : never;

/** Infers the parsed success payload for a typed RPC response or response promise. */
export type SuccessfulResponsePayload<TResponse> = [
  ResponseByOk<Awaited<TResponse>, true>,
] extends [never]
  ? ParsedPayload<Awaited<TResponse>>
  : ParsedPayload<ResponseByOk<Awaited<TResponse>, true>>;

/** Alias for `SuccessfulResponsePayload`; kept for callers that expect JSON success bodies. */
export type SuccessfulJsonPayload<TResponse> = SuccessfulResponsePayload<TResponse>;

/** Infers the parsed non-2xx payload for a typed RPC response or response promise. */
export type ErrorResponsePayload<TResponse> = [ResponseByOk<Awaited<TResponse>, false>] extends [
  never,
]
  ? never
  : ParsedPayload<ResponseByOk<Awaited<TResponse>, false>>;

type ErrorCodeFromPayload<TPayload> =
  TPayload extends RpcErrorEnvelope<infer TCode, unknown> ? TCode : never;

/** Infers the rpc4next error code union from a typed non-2xx error payload. */
export type ErrorResponseCode<TResponse> = ErrorCodeFromPayload<ErrorResponsePayload<TResponse>>;

type RpcRequestInput<TMethod> = TMethod extends { (...args: infer TArgs): unknown }
  ? TArgs extends []
    ? undefined
    : TArgs[0]
  : never;

type RpcResponseByStatus<
  TMethodOrResponsePromise,
  TStatus extends number,
  TResponse = RpcResponseSource<TMethodOrResponsePromise>,
> = TResponse extends { readonly status: infer TResponseStatus }
  ? TStatus extends TResponseStatus
    ? TResponse
    : never
  : never;

type RequestFieldGroup = {
  json: "body";
  formData: "body";
  headers: "requestHeaders";
  cookies: "requestHeaders";
};
type RpcRequestInferTarget = "input" | "query" | keyof RequestFieldGroup;
type RpcResponseInferStatus = number | "success" | "error";
type RpcResponseInferSelect = "payload" | "response";

type ExtractQueryInput<TInput> =
  NonNullable<TInput> extends { query?: infer TQuery }
    ? TQuery
    : NonNullable<TInput> extends { url?: infer TUrl }
      ? ExtractQueryInput<TUrl>
      : never;

// Optional properties also match the required fields of generated methods.
type ExtractRequestField<TInput, TField extends keyof RequestFieldGroup> =
  NonNullable<TInput> extends {
    [Group in RequestFieldGroup[TField]]?: { [Field in TField]?: infer TValue };
  }
    ? TValue
    : never;

type RpcQueryInput<TMethodOrUrl> = TMethodOrUrl extends {
  (...args: infer TArgs): unknown;
}
  ? ExtractQueryInput<TArgs[0]>
  : ExtractQueryInput<TMethodOrUrl>;

/**
 * Infers the input object accepted by a generated RPC method or `$url` helper.
 *
 * Pass a target such as `"query"`, `"json"`, `"formData"`, `"headers"`, or `"cookies"` when a form,
 * hook, or fixture only needs one part of the request.
 */
export type InferRpcRequestType<
  TMethodOrUrl,
  TTarget extends RpcRequestInferTarget = "input",
> = TTarget extends "input"
  ? RpcRequestInput<TMethodOrUrl>
  : TTarget extends "query"
    ? RpcQueryInput<TMethodOrUrl>
    : TTarget extends keyof RequestFieldGroup
      ? ExtractRequestField<RpcRequestInput<TMethodOrUrl>, TTarget>
      : never;

/**
 * Infers a parsed RPC response payload.
 *
 * The default returns the success payload. Pass `"error"` for all error payloads, a numeric status
 * for a status-specific payload, or `"response"` as the third generic to keep the typed `Response`
 * branch instead of parsing it.
 */
export type InferRpcResponseType<
  TMethodOrResponsePromise,
  TStatus extends RpcResponseInferStatus = "success",
  TSelect extends RpcResponseInferSelect = "payload",
> = TStatus extends "success"
  ? TSelect extends "response"
    ? GroupedResponse<RpcResponseSource<TMethodOrResponsePromise>, true>
    : SuccessfulResponsePayload<RpcResponseSource<TMethodOrResponsePromise>>
  : TStatus extends "error"
    ? TSelect extends "response"
      ? GroupedResponse<RpcResponseSource<TMethodOrResponsePromise>, false>
      : ErrorResponsePayload<RpcResponseSource<TMethodOrResponsePromise>>
    : TStatus extends number
      ? TSelect extends "response"
        ? RpcResponseByStatus<TMethodOrResponsePromise, TStatus>
        : ParsedPayload<RpcResponseByStatus<TMethodOrResponsePromise, TStatus>>
      : never;

/** Infers the rpc4next error code union produced by a generated RPC method. */
export type InferRpcErrorCode<TMethodOrResponsePromise> = ErrorResponseCode<
  RpcResponseSource<TMethodOrResponsePromise>
>;
