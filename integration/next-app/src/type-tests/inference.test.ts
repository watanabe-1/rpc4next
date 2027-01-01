import type { UseMutationOptions, UseQueryOptions } from "@tanstack/react-query";
import type {
  InferRpcErrorCode,
  InferRpcRequestType,
  InferRpcResponseType,
  TypedRpcResponse,
} from "rpc4next/client";
import type { RpcErrorEnvelope } from "rpc4next/server";
import { describe, expectTypeOf, it } from "vitest";

import {
  client,
  type SearchPageQuery,
  type ResponseJson,
  type IncludePostsQuery,
  type IncludeDraftsQuery,
} from "./fixtures";

describe("RPC inference utilities", () => {
  it("infers requests and successful responses from methods and promises", () => {
    type CreatePostInput = InferRpcRequestType<typeof client.api.posts.$post>;
    type ExpectedCreatePostInput = {
      url?: {
        hash?: string;
      };
      body: {
        json: {
          title: string;
        };
      };
    };
    const _createPostInputFromActual: ExpectedCreatePostInput = {} as CreatePostInput;
    const _createPostInputFromExpected: CreatePostInput = {} as ExpectedCreatePostInput;

    type ProcedureContractGet = ReturnType<
      (typeof client.api)["procedure-contract"]["_userId"]
    >["$get"];
    type OptionalProcedureInput = InferRpcRequestType<ProcedureContractGet>;
    expectTypeOf<OptionalProcedureInput>().toEqualTypeOf<
      | {
          url?: {
            query?: IncludePostsQuery;
            hash?: string;
          };
        }
      | undefined
    >();

    type CreatePostPayload = InferRpcResponseType<typeof client.api.posts.$post>;
    type ExpectedCreatePostPayload = {
      ok: true;
      title: string;
    };
    const _createPostPayloadFromActual: ExpectedCreatePostPayload = {} as CreatePostPayload;
    const _createPostPayloadFromExpected: CreatePostPayload = {} as ExpectedCreatePostPayload;

    type CreatePostPromisePayload = InferRpcResponseType<ReturnType<typeof client.api.posts.$post>>;
    expectTypeOf<CreatePostPromisePayload>().toEqualTypeOf<CreatePostPayload>();
  });

  it("infers guarded response variants and individual input fields", () => {
    type GuardedGet = ReturnType<(typeof client.api)["procedure-guarded"]["_userId"]>["$get"];
    type GuardedError = InferRpcResponseType<GuardedGet, "error">;
    type GuardedErrorCode = InferRpcErrorCode<GuardedGet>;
    expectTypeOf<GuardedErrorCode>().toEqualTypeOf<
      "BAD_REQUEST" | "INTERNAL_SERVER_ERROR" | "UNAUTHORIZED" | "FORBIDDEN" | "PLAN_REQUIRED"
    >();
    expectTypeOf<
      Extract<
        GuardedError,
        {
          error: {
            code: "PLAN_REQUIRED";
          };
        }
      >
    >().toExtend<{
      error: {
        code: "PLAN_REQUIRED";
        message: string;
        details?: {
          reason: "plan_upgrade_required";
        };
      };
    }>();

    type GuardedOkResponse = InferRpcResponseType<GuardedGet, 200, "response">;
    expectTypeOf<GuardedOkResponse>().toExtend<Response>();
    expectTypeOf<Extract<"cookies", keyof GuardedOkResponse>>().toBeNever();
    expectTypeOf<GuardedOkResponse>().toExtend<
      TypedRpcResponse<
        {
          ok: true;
          userId: string;
          includeDrafts: boolean;
          role: "reader" | "editor";
          organizationId: string;
          plan: "pro" | "enterprise";
          source: "procedure-guarded";
          requestId: string;
          traceId: string;
        },
        200,
        "application/json"
      >
    >();
    type GuardedBadRequestResponse = InferRpcResponseType<GuardedGet, 400, "response">;
    expectTypeOf<GuardedBadRequestResponse>().toExtend<
      TypedRpcResponse<
        {
          error: {
            code: "BAD_REQUEST";
            message: string;
            details?: unknown;
          };
        },
        400,
        "application/json"
      >
    >();
    type GuardedInternalErrorResponse = InferRpcResponseType<GuardedGet, 500, "response">;
    expectTypeOf<GuardedInternalErrorResponse>().toExtend<
      TypedRpcResponse<
        {
          error: {
            code: "INTERNAL_SERVER_ERROR";
            message: string;
            details?: unknown;
          };
        },
        500,
        "application/json"
      >
    >();
    expectTypeOf<InferRpcResponseType<GuardedGet, 200>>().toEqualTypeOf<{
      ok: true;
      userId: string;
      includeDrafts: boolean;
      role: "reader" | "editor";
      organizationId: string;
      plan: "pro" | "enterprise";
      source: "procedure-guarded";
      requestId: string;
      traceId: string;
    }>();
    expectTypeOf<InferRpcResponseType<GuardedGet, 400>>().toExtend<{
      error: {
        code: "BAD_REQUEST";
        message: string;
        details?: unknown;
      };
    }>();
    expectTypeOf<InferRpcResponseType<GuardedGet, 500>>().toExtend<{
      error: {
        code: "INTERNAL_SERVER_ERROR";
        message: string;
        details?: unknown;
      };
    }>();

    type SearchQuery = InferRpcRequestType<typeof client.patterns.search.$url, "query">;
    expectTypeOf<SearchQuery>().toEqualTypeOf<SearchPageQuery>();
    type GuardedQuery = InferRpcRequestType<GuardedGet, "query">;
    expectTypeOf<GuardedQuery>().toEqualTypeOf<IncludeDraftsQuery>();
    type CreatePostJson = InferRpcRequestType<typeof client.api.posts.$post, "json">;
    expectTypeOf<CreatePostJson>().toEqualTypeOf<{ title: string }>();
    type ProcedureFormData = InferRpcRequestType<
      (typeof client.api)["procedure-form-data"]["$post"],
      "formData"
    >;
    expectTypeOf<ProcedureFormData>().toEqualTypeOf<FormData>();
    type RequestMetaHeaders = InferRpcRequestType<
      (typeof client.api)["request-meta"]["$get"],
      "headers"
    >;
    expectTypeOf<RequestMetaHeaders>().toEqualTypeOf<{
      "x-integration-test": string;
    }>();
    type RequestMetaCookies = InferRpcRequestType<
      (typeof client.api)["request-meta"]["$get"],
      "cookies"
    >;
    expectTypeOf<RequestMetaCookies>().toEqualTypeOf<{
      session: string;
    }>();
  });

  it("aligns compact response inference with successful JSON payloads", async () => {
    const guardedPayload = await client.api["procedure-guarded"]
      ._userId("procedure-user")
      .$get({
        requestHeaders: {
          headers: {
            "x-demo-user": "procedure-user",
            "x-demo-role": "editor",
          },
        },
      })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));

        return response.json();
      });
    type GuardedGet = ReturnType<(typeof client.api)["procedure-guarded"]["_userId"]>["$get"];
    expectTypeOf<typeof guardedPayload>().toEqualTypeOf<InferRpcResponseType<GuardedGet>>();
    expectTypeOf<typeof guardedPayload>().toEqualTypeOf<{
      ok: true;
      userId: string;
      includeDrafts: boolean;
      role: "reader" | "editor";
      organizationId: string;
      plan: "pro" | "enterprise";
      source: "procedure-guarded";
      requestId: string;
      traceId: string;
    }>();

    type CreatePostMutationInput = InferRpcRequestType<typeof client.api.posts.$post>;
    expectTypeOf<
      Parameters<typeof client.api.posts.$post>[0]
    >().toEqualTypeOf<CreatePostMutationInput>();
    const createPostPayload = await client.api.posts
      .$post({
        body: { json: { title: "integration type test" } },
      })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));

        return response.json();
      });
    type CreatePostPayload = InferRpcResponseType<typeof client.api.posts.$post>;
    type ExpectedCreatePostMutationPayload = {
      ok: true;
      title: string;
    };
    const _createPostMutationPayloadFromActual: ExpectedCreatePostMutationPayload =
      createPostPayload;
    const _createPostMutationPayloadFromExpected: CreatePostPayload =
      {} as ExpectedCreatePostMutationPayload;
    expectTypeOf<typeof createPostPayload>().toEqualTypeOf<CreatePostPayload>();
  });

  it("keeps typed response JSON readable before and after narrowing", () => {
    type GuardedGet = ReturnType<(typeof client.api)["procedure-guarded"]["_userId"]>["$get"];
    type GuardedResponse = Awaited<ReturnType<GuardedGet>>;
    type GuardedSuccessPayload = InferRpcResponseType<GuardedGet>;
    type GuardedErrorPayload = InferRpcResponseType<GuardedGet, "error">;
    type GuardedForbiddenPayload = InferRpcResponseType<GuardedGet, 403>;
    type ExpectedGuardedForbiddenPayload =
      | RpcErrorEnvelope<
          "FORBIDDEN",
          {
            reason: "suspended_account";
          }
        >
      | RpcErrorEnvelope<
          "FORBIDDEN",
          {
            reason: "editor_only";
          }
        >;

    expectTypeOf<ResponseJson<GuardedResponse>>().toExtend<
      GuardedSuccessPayload | GuardedErrorPayload
    >();
    expectTypeOf<GuardedForbiddenPayload>().toEqualTypeOf<ExpectedGuardedForbiddenPayload>();

    const _assertResponseNarrowing = async (response: GuardedResponse): Promise<void> => {
      const unbranchedPayload = await response.json();
      const _unbranchedPayload: GuardedSuccessPayload | GuardedErrorPayload = unbranchedPayload;

      if (response.status === 403) {
        const payload = await response.json();
        const _forbiddenPayload: GuardedForbiddenPayload = payload;
        expectTypeOf<typeof payload>().toEqualTypeOf<ExpectedGuardedForbiddenPayload>();

        return;
      }

      if (!response.ok) {
        const payload = await response.json();
        const _errorPayload: GuardedErrorPayload = payload;

        return;
      }

      const payload = await response.json();
      const _successPayload: GuardedSuccessPayload = payload;
    };
  });

  it("types React Query options from generated RPC methods", () => {
    type GuardedGet = ReturnType<(typeof client.api)["procedure-guarded"]["_userId"]>["$get"];
    type GuardedPayload = InferRpcResponseType<GuardedGet>;
    type CreatePostInput = InferRpcRequestType<typeof client.api.posts.$post>;
    type CreatePostPayload = InferRpcResponseType<typeof client.api.posts.$post>;

    const _guardedQueryOptions = {
      queryKey: ["guarded", "procedure-user"] as const,
      queryFn: () =>
        client.api["procedure-guarded"]
          ._userId("procedure-user")
          .$get({
            requestHeaders: {
              headers: {
                "x-demo-user": "procedure-user",
                "x-demo-role": "editor",
              },
            },
          })
          .then(async (response) => {
            if (!response.ok) throw new Error(String(response.status));

            return response.json();
          }),
    } satisfies UseQueryOptions<GuardedPayload>;

    const _createPostMutationOptions = {
      mutationFn: (input) =>
        client.api.posts.$post(input).then(async (response) => {
          if (!response.ok) throw new Error(String(response.status));

          return response.json();
        }),
      onSuccess: (payload) => {
        expectTypeOf(payload).toEqualTypeOf<CreatePostPayload>();
      },
    } satisfies UseMutationOptions<CreatePostPayload, Error, CreatePostInput>;

    expectTypeOf<
      Awaited<ReturnType<typeof _guardedQueryOptions.queryFn>>
    >().toEqualTypeOf<GuardedPayload>();
    expectTypeOf<
      Parameters<typeof _createPostMutationOptions.mutationFn>[0]
    >().toEqualTypeOf<CreatePostInput>();
    expectTypeOf<
      Awaited<ReturnType<typeof _createPostMutationOptions.mutationFn>>
    >().toEqualTypeOf<CreatePostPayload>();
  });
});
