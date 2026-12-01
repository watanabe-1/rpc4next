type OptionalWhitespace = " " | "\t";

type Trim<T extends string> = T extends `${OptionalWhitespace}${infer R}`
  ? Trim<R>
  : T extends `${infer R}${OptionalWhitespace}`
    ? Trim<R>
    : T;

/** Classification only: retain the original Content-Type in response metadata and headers. */
export type NormalizeMediaType<T extends string> = T extends `${infer MediaType};${string}`
  ? Lowercase<Trim<MediaType>>
  : Lowercase<Trim<T>>;

export type JsonMediaType = "application/json" | `${string}+json`;

// Distribute before normalization so ContentType's known literals survive its broad string branch.
export type JsonPayload<C extends string, J> = C extends unknown
  ? NormalizeMediaType<C> extends JsonMediaType
    ? J
    : never
  : never;

export type JsonAccessor<C extends string, J> = C extends unknown
  ? NormalizeMediaType<C> extends JsonMediaType
    ? () => Promise<J>
    : () => Promise<never>
  : never;

export type TextAccessor<C extends string, D> = C extends unknown
  ? NormalizeMediaType<C> extends "text/plain"
    ? D extends string
      ? () => Promise<D>
      : () => Promise<never>
    : () => Promise<string>
  : never;
