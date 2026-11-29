import type { ContentType } from "./content-type-types";
import type { HttpStatusCode } from "./http-status-code-types";

declare const responseTypeSymbol: unique symbol;

/** Type-only response metadata shared across the server and fetch client boundary. */
export interface RpcResponseMetadata<
  TData,
  TStatus extends HttpStatusCode,
  TContentType extends ContentType,
> {
  readonly [responseTypeSymbol]: {
    data: TData;
    status: TStatus;
    contentType: TContentType;
  };
}
