import { describe, expectTypeOf, it } from "vitest";

import type { TypedNextResponse } from "../server";
import { createRouteProcedure } from "../server/procedure";
import type { ProcedureRouteContract } from "../server/procedure-types";
import type {
  ErrorResponseCode,
  ErrorResponsePayload,
  InferRpcErrorCode,
  SuccessfulJsonPayload,
  SuccessfulResponsePayload,
} from "./inference";

describe("response payload types", () => {
  type NotFoundResponse = TypedNextResponse<
    { error: { code: "NOT_FOUND"; message: string } },
    404,
    "application/json"
  >;

  it("keeps envelope codes when text or custom JSON errors are mixed in", () => {
    type TextError = TypedNextResponse<"rate-limited", 429, "text/plain">;
    type JsonError = TypedNextResponse<{ reason: "unavailable" }, 503, "application/json">;
    type MixedErrors = NotFoundResponse | TextError | JsonError;

    expectTypeOf<ErrorResponseCode<NotFoundResponse | TextError>>().toEqualTypeOf<"NOT_FOUND">();
    expectTypeOf<ErrorResponseCode<NotFoundResponse | JsonError>>().toEqualTypeOf<"NOT_FOUND">();
    expectTypeOf<ErrorResponseCode<Promise<MixedErrors>>>().toEqualTypeOf<"NOT_FOUND">();
    expectTypeOf<InferRpcErrorCode<() => Promise<MixedErrors>>>().toEqualTypeOf<"NOT_FOUND">();
    expectTypeOf<InferRpcErrorCode<Promise<MixedErrors>>>().toEqualTypeOf<"NOT_FOUND">();
    expectTypeOf<ErrorResponsePayload<MixedErrors>>().toEqualTypeOf<
      { error: { code: "NOT_FOUND"; message: string } } | "rate-limited" | { reason: "unavailable" }
    >();
  });

  it("combines built-in and custom envelope codes while excluding success codes", () => {
    type Responses =
      | NotFoundResponse
      | TypedNextResponse<
          { error: { code: "PLAN_REQUIRED"; message: string; details: { plan: string } } },
          403,
          "application/json"
        >
      | TypedNextResponse<string, 429, "text/plain">
      | TypedNextResponse<
          { error: { code: "SUCCESS_BODY"; message: string } },
          200,
          "application/json"
        >;

    expectTypeOf<ErrorResponseCode<Responses>>().toEqualTypeOf<"NOT_FOUND" | "PLAN_REQUIRED">();
  });

  it("returns never when there are no error envelopes", () => {
    type NonEnvelopeErrors =
      | TypedNextResponse<string, 429, "text/plain">
      | TypedNextResponse<{ reason: string }, 400, "application/json">;
    type Success = TypedNextResponse<{ ok: true }, 200, "application/json">;

    expectTypeOf<ErrorResponseCode<NonEnvelopeErrors>>().toEqualTypeOf<never>();
    expectTypeOf<ErrorResponseCode<Success>>().toEqualTypeOf<never>();
    expectTypeOf<ErrorResponseCode<never>>().toEqualTypeOf<never>();
    expectTypeOf<InferRpcErrorCode<() => Promise<Success>>>().toEqualTypeOf<never>();
  });

  it("keeps handler and onError codes in an actual mixed-format procedure", () => {
    const routeContract = {
      pathname: "/test",
      params: {},
    } as ProcedureRouteContract<"/test", Record<never, never>>;
    const { GET } = createRouteProcedure({
      onError: (_error, { response }) => response.error("INTERNAL_SERVER_ERROR"),
    })
      .forRoute(routeContract)
      .handle(({ request, response }) => {
        if (request.nextUrl.searchParams.has("missing")) {
          return response.error("NOT_FOUND");
        }

        return response.text("rate-limited", { status: 429 });
      })
      .get({});

    expectTypeOf<ErrorResponseCode<ReturnType<typeof GET>>>().toEqualTypeOf<
      "NOT_FOUND" | "INTERNAL_SERVER_ERROR"
    >();
    expectTypeOf<InferRpcErrorCode<typeof GET>>().toEqualTypeOf<
      "NOT_FOUND" | "INTERNAL_SERVER_ERROR"
    >();
  });

  it("infers success and error payloads from response unions", () => {
    type Responses =
      | TypedNextResponse<{ ok: true; value: string }, 200, "application/json">
      | TypedNextResponse<
          { error: { code: "NOT_FOUND"; message: string } },
          404,
          "application/json"
        >;
    expectTypeOf<SuccessfulResponsePayload<Responses>>().toEqualTypeOf<{
      ok: true;
      value: string;
    }>();
    expectTypeOf<SuccessfulJsonPayload<Responses>>().toEqualTypeOf<{ ok: true; value: string }>();
    expectTypeOf<ErrorResponsePayload<Responses>>().toEqualTypeOf<{
      error: { code: "NOT_FOUND"; message: string };
    }>();
    expectTypeOf<ErrorResponseCode<Responses>>().toEqualTypeOf<"NOT_FOUND">();
  });

  it("infers payload types for non-JSON and bodyless responses", () => {
    expectTypeOf<
      SuccessfulResponsePayload<TypedNextResponse<"accepted", 200, "text/plain">>
    >().toEqualTypeOf<"accepted">();
    expectTypeOf<
      SuccessfulResponsePayload<TypedNextResponse<string, 200, "image/svg+xml">>
    >().toEqualTypeOf<Blob>();
    expectTypeOf<
      SuccessfulResponsePayload<TypedNextResponse<unknown, 204, "application/json">>
    >().toEqualTypeOf<undefined>();
  });
});
