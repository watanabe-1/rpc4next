import { describe, expectTypeOf, it } from "vitest";

import type { TypedNextResponse } from "../server";
import { createRouteProcedure } from "../server/procedure";
import type { ProcedureRouteContract } from "../server/procedure-types";
import type {
  ErrorResponseCode,
  ErrorResponsePayload,
  InferRpcErrorCode,
  InferRpcRequestType,
  InferRpcResponseType,
  SuccessfulJsonPayload,
  SuccessfulResponsePayload,
} from "./inference";

describe("request input types", () => {
  it("selects required inputs by field, including a union of targets", () => {
    type Input = {
      url: { query: { page: string } };
      body: { json: { name: string } };
      requestHeaders: { headers: { version: string }; cookies: { session: string } };
    };
    type Method = (input: Input) => Promise<Response>;

    expectTypeOf<InferRpcRequestType<Method>>().toEqualTypeOf<Input>();
    expectTypeOf<InferRpcRequestType<Method, "query">>().toEqualTypeOf<{ page: string }>();
    expectTypeOf<InferRpcRequestType<Method, "json">>().toEqualTypeOf<{ name: string }>();
    expectTypeOf<InferRpcRequestType<Method, "formData">>().toBeNever();
    expectTypeOf<InferRpcRequestType<Method, "headers" | "cookies">>().toEqualTypeOf<
      { version: string } | { session: string }
    >();
  });

  it("unwraps optional inputs and accepts query options directly", () => {
    type Method = (input?: {
      body?: { formData?: FormData };
      requestHeaders?: { cookies?: { session: string } };
    }) => Promise<Response>;

    expectTypeOf<InferRpcRequestType<Method, "formData">>().toEqualTypeOf<FormData>();
    expectTypeOf<InferRpcRequestType<Method, "cookies">>().toEqualTypeOf<{ session: string }>();
    expectTypeOf<InferRpcRequestType<{ query?: { q: string } }, "query">>().toEqualTypeOf<{
      q: string;
    }>();
  });
});

describe("response payload types", () => {
  it("uses literal ok flags to narrow responses without RPC metadata", () => {
    type Success = { ok: true; json: () => Promise<"done"> };
    type Failure = { ok: false; json: () => Promise<"failed"> };
    type Method = () => Promise<Success | Failure>;

    expectTypeOf<InferRpcResponseType<Method>>().toEqualTypeOf<"done">();
    expectTypeOf<InferRpcResponseType<Method, "error">>().toEqualTypeOf<"failed">();
    expectTypeOf<InferRpcResponseType<Method, "success", "response">>().toEqualTypeOf<Success>();
    expectTypeOf<InferRpcResponseType<Method, "error", "response">>().toEqualTypeOf<Failure>();
    expectTypeOf<InferRpcResponseType<Response, "success", "response">>().toEqualTypeOf<Response>();
    expectTypeOf<InferRpcResponseType<Response, "error", "response">>().toBeNever();
    expectTypeOf<InferRpcResponseType<Failure, "success", "response">>().toBeNever();
    expectTypeOf<InferRpcResponseType<undefined, "success", "response">>().toBeNever();
  });

  type NotFoundResponse = TypedNextResponse<
    { error: { code: "NOT_FOUND"; message: string } },
    404,
    "application/json"
  >;

  it("narrows a single response carrying both success and failure statuses", () => {
    type Result = TypedNextResponse<{ message: string }, 200 | 404, "application/json">;
    type Success = InferRpcResponseType<Result, "success", "response">;
    type Failure = InferRpcResponseType<Result, "error", "response">;
    expectTypeOf<Success["status"]>().toEqualTypeOf<200>();
    expectTypeOf<Success["ok"]>().toEqualTypeOf<true>();
    expectTypeOf<Failure["status"]>().toEqualTypeOf<404>();
    expectTypeOf<Failure["ok"]>().toEqualTypeOf<false>();
    expectTypeOf<InferRpcResponseType<Success, "error", "response">>().toBeNever();
    expectTypeOf<InferRpcResponseType<Failure, "success", "response">>().toBeNever();
  });

  it("does not expose a known 404 as a successful response", () => {
    type Method = () => Promise<NotFoundResponse>;
    expectTypeOf<InferRpcResponseType<Method, "success", "response">>().toBeNever();
    expectTypeOf<
      InferRpcResponseType<Method, "error", "response">
    >().toEqualTypeOf<NotFoundResponse>();
  });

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
