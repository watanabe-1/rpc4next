import type { ContentType } from "../lib/content-type-types";
import type { HttpStatusCode } from "../lib/http-status-code-types";
import type { JsonPayload } from "../lib/media-type-types";
import type { RpcResponseMetadata } from "../lib/response-types";
import type { TypedNextResponse } from "../server/types";

/** A fetch Response with typed payload and status, without server-only NextResponse APIs. */
export interface TypedRpcResponse<
  TData = unknown,
  TStatus extends HttpStatusCode = HttpStatusCode,
  TContentType extends ContentType = ContentType,
  TJson = JsonPayload<TContentType, TData>,
>
  extends Response, RpcResponseMetadata<TData, TStatus, TContentType> {
  json: TypedNextResponse<TData, TStatus, TContentType, TJson>["json"];
  text: TypedNextResponse<TData, TStatus, TContentType, TJson>["text"];
  readonly ok: TypedNextResponse<TData, TStatus, TContentType, TJson>["ok"];
  readonly status: TypedNextResponse<TData, TStatus, TContentType, TJson>["status"];
}
