import type { UseMutationOptions, UseQueryOptions } from "@tanstack/react-query";
import {
  createRpcClient,
  type ErrorResponseCode,
  type ErrorResponsePayload,
  type InferRpcErrorCode,
  type InferRpcRequestType,
  type InferRpcResponseType,
  type RpcClientCreationOptions,
  type SuccessfulResponsePayload,
  type TypedRpcResponse,
} from "rpc4next/client";
import { createRpcTestClient, type RpcTestClientOptions } from "rpc4next/client/test";
import type { ContentType, HttpStatusCode, RpcErrorEnvelope } from "rpc4next/server";
import { describe, expectTypeOf, it } from "vitest";

import type { PathStructure } from "./generated/rpc";

const baseUrl = "http://127.0.0.1:3000";

const client = createRpcClient<PathStructure>(baseUrl, {
  cookieMode: "explicit",
  fetch: async () =>
    new Response("{}", {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
});

type SearchPageQuery = {
  q?: string | string[] | undefined;
};
type NativePageQuery = {
  term?: string | string[] | undefined;
  page?: string | undefined;
};
type InferredPageQuery = {
  foo?: string | undefined;
};
type NativeRouteQuery = {
  filter?: string | undefined;
};
type ExpectTrue<T extends true> = T;
type ResponseJson<TResponse> = TResponse extends { json: () => Promise<infer TJson> }
  ? TJson
  : never;
type ResponseStatus<TResponse> = TResponse extends { readonly status: infer TStatus }
  ? TStatus
  : never;
type HasJsonVariant<TResponse, TJson> = [Extract<ResponseJson<TResponse>, TJson>] extends [never]
  ? false
  : true;
type HasStatus<TResponse, TStatus extends HttpStatusCode> =
  TStatus extends ResponseStatus<TResponse> ? true : false;
type HasVariant<TUnion, TVariant> = [Extract<TUnion, TVariant>] extends [never] ? false : true;
type HasResponseVariant<
  TResponse,
  TJson,
  TStatus extends HttpStatusCode,
  TContentType extends ContentType = "application/json",
> = HasVariant<TResponse, TypedRpcResponse<TJson, TStatus, TContentType>>;
type IncludePostsQuery = {
  includePosts?: "true" | "false" | undefined;
};
type IncludeDraftsQuery = {
  includeDrafts?: "true" | "false" | undefined;
};
type SharedProcedureOnErrorResponse = TypedRpcResponse<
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
type SharedProcedureValidationErrorResponse = TypedRpcResponse<unknown, 400, "application/json">;

describe("integration next-app generated RPC type coverage", () => {
  it("infers the generated client signatures for query, body, and headers", () => {
    type NativeDynamicBuilder = (typeof client.api)["next-native"]["_itemId"];
    type NativeDynamicUrl = ReturnType<NativeDynamicBuilder>["$url"];
    type ExpectedNativeDynamicUrl = (url?: { query?: NativeRouteQuery; hash?: string }) => {
      pathname: string;
      path: string;
      relativePath: string;
      params: {
        itemId: string;
      };
    };
    expectTypeOf<NativeDynamicUrl>().toEqualTypeOf<ExpectedNativeDynamicUrl>();

    type UsersUrl = ReturnType<typeof client.api.users._userId>["$url"];
    type ExpectedUsersUrl = (url?: { query?: IncludePostsQuery; hash?: string }) => {
      pathname: string;
      path: string;
      relativePath: string;
      params: {
        userId: string;
      };
    };

    expectTypeOf<UsersUrl>().toEqualTypeOf<ExpectedUsersUrl>();

    type ProcedureContractNode = (typeof client.api)["procedure-contract"];
    type ProcedureContractUrl = ReturnType<ProcedureContractNode["_userId"]>["$url"];
    type ExpectedProcedureContractUrl = (url?: { query?: IncludePostsQuery; hash?: string }) => {
      pathname: string;
      path: string;
      relativePath: string;
      params: {
        userId: string;
      };
    };
    expectTypeOf<ProcedureContractUrl>().toEqualTypeOf<ExpectedProcedureContractUrl>();

    type ProcedureGuardedNode = (typeof client.api)["procedure-guarded"];
    type ProcedureGuardedUrl = ReturnType<ProcedureGuardedNode["_userId"]>["$url"];
    type ExpectedProcedureGuardedUrl = (url?: { query?: IncludeDraftsQuery; hash?: string }) => {
      pathname: string;
      path: string;
      relativePath: string;
      params: {
        userId: string;
      };
    };
    expectTypeOf<ProcedureGuardedUrl>().toEqualTypeOf<ExpectedProcedureGuardedUrl>();

    type SearchPageUrl = (typeof client.patterns.search)["$url"];
    type ExpectedSearchPageUrl = (url?: { query?: SearchPageQuery; hash?: string }) => {
      pathname: string;
      path: string;
      relativePath: string;
      params: Record<string, string>;
    };
    expectTypeOf<SearchPageUrl>().toEqualTypeOf<ExpectedSearchPageUrl>();

    type NativeQueryPageUrl = (typeof client.patterns)["native-query"]["$url"];
    type ExpectedNativeQueryPageUrl = (url?: { query?: NativePageQuery; hash?: string }) => {
      pathname: string;
      path: string;
      relativePath: string;
      params: Record<string, string>;
    };
    expectTypeOf<NativeQueryPageUrl>().toEqualTypeOf<ExpectedNativeQueryPageUrl>();

    type InferredQueryPageUrl = (typeof client.patterns)["inferred-query"]["$url"];
    type ExpectedInferredQueryPageUrl = (url?: { query?: InferredPageQuery; hash?: string }) => {
      pathname: string;
      path: string;
      relativePath: string;
      params: Record<string, string>;
    };
    expectTypeOf<InferredQueryPageUrl>().toEqualTypeOf<ExpectedInferredQueryPageUrl>();

    type PostsArg = Parameters<typeof client.api.posts.$post>[0];
    type ExpectedPostsArg = {
      url?: {
        hash?: string;
      };
      body: {
        json: {
          title: string;
        };
      };
    };
    const _postsArgFromActual: ExpectedPostsArg = {} as PostsArg;
    const _postsArgFromExpected: PostsArg = {} as ExpectedPostsArg;

    type RequestMetaGet = (typeof client.api)["request-meta"]["$get"];
    type RequestMetaArg = Parameters<RequestMetaGet>[0];
    type ExpectedRequestMetaArg = {
      url?: {
        hash?: string;
      };
      requestHeaders: {
        headers: {
          "x-integration-test": string;
        };
        cookies: {
          session: string;
        };
      };
    };
    const _requestMetaArgFromActual: ExpectedRequestMetaArg = {} as RequestMetaArg;
    const _requestMetaArgFromExpected: RequestMetaArg = {} as ExpectedRequestMetaArg;

    type ProcedureSubmitPost = (typeof client.api)["procedure-submit"]["$post"];
    type ProcedureSubmitArg = Parameters<ProcedureSubmitPost>[0];
    type ExpectedProcedureSubmitArg = {
      url?: {
        hash?: string;
      };
      body: {
        json: {
          title: string;
        };
      };
      requestHeaders: {
        headers: {
          "x-procedure-test": string;
        };
        cookies: {
          session: string;
        };
      };
    };
    const _procedureSubmitArgFromActual: ExpectedProcedureSubmitArg = {} as ProcedureSubmitArg;
    const _procedureSubmitArgFromExpected: ProcedureSubmitArg = {} as ExpectedProcedureSubmitArg;

    type ProcedureFormDataPost = (typeof client.api)["procedure-form-data"]["$post"];
    type ProcedureFormDataArg = Parameters<ProcedureFormDataPost>[0];
    type ExpectedProcedureFormDataArg = {
      url?: {
        hash?: string;
      };
      body: {
        formData: FormData;
      };
    };
    const _procedureFormDataArgFromActual: ExpectedProcedureFormDataArg =
      {} as ProcedureFormDataArg;
    const _procedureFormDataArgFromExpected: ProcedureFormDataArg =
      {} as ExpectedProcedureFormDataArg;

    void _postsArgFromActual;
    void _postsArgFromExpected;
    void _requestMetaArgFromActual;
    void _requestMetaArgFromExpected;
    void _procedureSubmitArgFromActual;
    void _procedureSubmitArgFromExpected;
    void _procedureFormDataArgFromActual;
    void _procedureFormDataArgFromExpected;
  });

  it("exports compact RPC inference utility types", () => {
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

    void _createPostInputFromActual;
    void _createPostInputFromExpected;
    void _createPostPayloadFromActual;
    void _createPostPayloadFromExpected;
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

    void _createPostMutationPayloadFromActual;
    void _createPostMutationPayloadFromExpected;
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
        void _forbiddenPayload;

        return;
      }

      if (!response.ok) {
        const payload = await response.json();
        const _errorPayload: GuardedErrorPayload = payload;
        void _errorPayload;

        return;
      }

      const payload = await response.json();
      const _successPayload: GuardedSuccessPayload = payload;
      void _successPayload;
      void _unbranchedPayload;
    };

    void _assertResponseNarrowing;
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

  it("infers the generated response types for integration routes", async () => {
    const _nativeNextResponse = await client.api["next-native"].$get();
    type ExpectedNativeNextResponse =
      | TypedRpcResponse<unknown, HttpStatusCode, ContentType>
      | TypedRpcResponse<
          {
            ok: boolean;
            mode: string;
          },
          HttpStatusCode,
          ContentType
        >
      | TypedRpcResponse<
          {
            error: {
              code: string;
              message: string;
              details?: unknown;
            };
          },
          400 | 401 | 403 | 404 | 409 | 422 | 429 | 500,
          "application/json"
        >;
    expectTypeOf<typeof _nativeNextResponse>().toExtend<ExpectedNativeNextResponse>();

    const _explicitOutputResponse = await client.api["explicit-output"].$get();
    type ExpectedExplicitOutputResponse =
      | TypedRpcResponse<
          {
            ok: true;
            source: "explicit-output";
          },
          HttpStatusCode,
          ContentType
        >
      | TypedRpcResponse<
          {
            error: {
              code: string;
              message: string;
              details?: unknown;
            };
          },
          400 | 401 | 403 | 404 | 409 | 422 | 429 | 500,
          "application/json"
        >;
    expectTypeOf<typeof _explicitOutputResponse>().toExtend<ExpectedExplicitOutputResponse>();

    const _contractRouteResponse = await client.api["contract-route"].$get();
    type ExpectedContractRouteResponse =
      | TypedRpcResponse<
          {
            ok: true;
            source: "contract-route";
          },
          200,
          "application/json"
        >
      | SharedProcedureValidationErrorResponse
      | SharedProcedureOnErrorResponse;
    expectTypeOf<typeof _contractRouteResponse>().toExtend<ExpectedContractRouteResponse>();
    type _contractRouteKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof _contractRouteResponse,
        {
          ok: true;
          source: "contract-route";
        },
        200
      >
    >;
    type _contractRouteKeepsValidationError = ExpectTrue<
      HasVariant<typeof _contractRouteResponse, SharedProcedureValidationErrorResponse>
    >;
    type _contractRouteKeepsDefaultError = ExpectTrue<
      HasVariant<typeof _contractRouteResponse, SharedProcedureOnErrorResponse>
    >;

    const _procedureContractResponse = await client.api["procedure-contract"]
      ._userId("procedure-user")
      .$get({
        url: { query: { includePosts: "true" } },
      });
    type ExpectedProcedureContractResponse =
      | TypedRpcResponse<
          {
            ok: true;
            userId: string;
            includePosts: boolean;
            source: "procedure-contract";
            requestId: string;
          },
          200,
          "application/json"
        >
      | TypedRpcResponse<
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
      | SharedProcedureOnErrorResponse;
    expectTypeOf<typeof _procedureContractResponse>().toExtend<ExpectedProcedureContractResponse>();
    type ProcedureContractPayload = SuccessfulResponsePayload<typeof _procedureContractResponse>;
    expectTypeOf<ProcedureContractPayload>().toEqualTypeOf<{
      ok: true;
      userId: string;
      includePosts: boolean;
      source: "procedure-contract";
      requestId: string;
    }>();
    const _procedureContractPayloadFromJson = await client.api["procedure-contract"]
      ._userId("procedure-user")
      .$get({
        url: { query: { includePosts: "true" } },
      })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));

        return response.json();
      });
    expectTypeOf<
      typeof _procedureContractPayloadFromJson
    >().toEqualTypeOf<ProcedureContractPayload>();
    const _procedureDefaultsErrorResponse = await client.api["procedure-defaults-error"].$get({
      url: { query: { mode: "deny" } },
    });
    type ProcedureDefaultsErrorPayload = ErrorResponsePayload<
      typeof _procedureDefaultsErrorResponse
    >;
    type ProcedureDefaultsErrorCode = ErrorResponseCode<typeof _procedureDefaultsErrorResponse>;
    expectTypeOf<ProcedureDefaultsErrorCode>().toEqualTypeOf<
      "BAD_REQUEST" | "FORBIDDEN" | "INTERNAL_SERVER_ERROR"
    >();
    type ProcedureDefaultsForbiddenPayload = Extract<
      ProcedureDefaultsErrorPayload,
      {
        error: {
          code: "FORBIDDEN";
        };
      }
    >;
    expectTypeOf<ProcedureDefaultsForbiddenPayload>().toExtend<{
      error: {
        code: "FORBIDDEN";
        message: string;
        details?: {
          reason: "defaults_formatter";
        };
      };
    }>();
    type _procedureContractKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof _procedureContractResponse,
        {
          ok: true;
          userId: string;
          includePosts: boolean;
          source: "procedure-contract";
          requestId: string;
        },
        200
      >
    >;
    type _procedureContractKeepsValidationError = ExpectTrue<
      HasVariant<typeof _procedureContractResponse, SharedProcedureValidationErrorResponse>
    >;
    type _procedureContractKeepsDefaultError = ExpectTrue<
      HasVariant<typeof _procedureContractResponse, SharedProcedureOnErrorResponse>
    >;

    const _nativeDynamicResponse = await client.api["next-native"]._itemId("native-item").$get();
    type ExpectedNativeDynamicResponse =
      | TypedRpcResponse<unknown, HttpStatusCode, ContentType>
      | TypedRpcResponse<
          {
            ok: boolean;
            itemId: string;
            filter: string;
          },
          HttpStatusCode,
          ContentType
        >
      | TypedRpcResponse<
          {
            error: {
              code: string;
              message: string;
              details?: unknown;
            };
          },
          400 | 401 | 403 | 404 | 409 | 422 | 429 | 500,
          "application/json"
        >;
    expectTypeOf<typeof _nativeDynamicResponse>().toExtend<ExpectedNativeDynamicResponse>();

    const nativeResponseJson = await client.api["next-native-response"].$get();
    const _nativeResponseJson: TypedRpcResponse<unknown, HttpStatusCode, ContentType> =
      nativeResponseJson;

    const usersResponse = await client.api.users._userId("demo-user").$get({
      url: { query: { includePosts: "true" } },
    });
    type UsersResponse = typeof usersResponse;
    type UsersSuccessResponse = Extract<UsersResponse, { ok: true }>;
    expectTypeOf<typeof usersResponse>().toExtend<
      | TypedRpcResponse<
          {
            ok: boolean;
            userId: string;
            includePosts: boolean;
          },
          200,
          "application/json"
        >
      | TypedRpcResponse<unknown, 400, "application/json">
      | SharedProcedureOnErrorResponse
    >();
    type _usersResponseKeepsValidationError = ExpectTrue<
      HasVariant<typeof usersResponse, SharedProcedureValidationErrorResponse>
    >;
    type _usersResponseKeepsDefaultError = ExpectTrue<
      HasVariant<typeof usersResponse, SharedProcedureOnErrorResponse>
    >;

    if (usersResponse.ok) {
      const _usersOkResponse: UsersSuccessResponse = usersResponse;
    }

    const postsResponse = await client.api.posts.$post({
      body: { json: { title: "integration type test" } },
    });
    type PostsResponse = typeof postsResponse;
    type PostsSuccessResponse = Extract<PostsResponse, { ok: true }>;
    expectTypeOf<typeof postsResponse>().toExtend<
      | TypedRpcResponse<
          {
            ok: boolean;
            title: string;
          },
          201,
          "application/json"
        >
      | TypedRpcResponse<unknown, 400, "application/json">
      | SharedProcedureOnErrorResponse
    >();
    type _postsResponseKeepsValidationError = ExpectTrue<
      HasVariant<typeof postsResponse, SharedProcedureValidationErrorResponse>
    >;
    type _postsResponseKeepsDefaultError = ExpectTrue<
      HasVariant<typeof postsResponse, SharedProcedureOnErrorResponse>
    >;

    if (postsResponse.ok) {
      const _postsOkResponse: PostsSuccessResponse = postsResponse;
    }

    const requestMetaResponse = await client.api["request-meta"].$get({
      requestHeaders: {
        headers: { "x-integration-test": "header-ok" },
        cookies: { session: "cookie-ok" },
      },
    });
    type RequestMetaResponse = typeof requestMetaResponse;
    type RequestMetaSuccessResponse = Extract<RequestMetaResponse, { ok: true }>;
    expectTypeOf<typeof requestMetaResponse>().toExtend<
      | TypedRpcResponse<
          {
            header: string;
            session: string;
          },
          200,
          "application/json"
        >
      | TypedRpcResponse<unknown, 400, "application/json">
      | SharedProcedureOnErrorResponse
    >();
    type _requestMetaResponseKeepsValidationError = ExpectTrue<
      HasVariant<typeof requestMetaResponse, SharedProcedureValidationErrorResponse>
    >;
    type _requestMetaResponseKeepsDefaultError = ExpectTrue<
      HasVariant<typeof requestMetaResponse, SharedProcedureOnErrorResponse>
    >;

    if (requestMetaResponse.ok) {
      const _requestMetaOkResponse: RequestMetaSuccessResponse = requestMetaResponse;
    }

    const procedureSubmitResponse = await client.api["procedure-submit"].$post({
      body: { json: { title: "procedure-submit" } },
      requestHeaders: {
        headers: { "x-procedure-test": "header-ok" },
        cookies: { session: "cookie-ok" },
      },
    });
    type ExpectedProcedureSubmitResponse =
      | TypedRpcResponse<
          {
            ok: true;
            title: string;
            header: string;
            session: string;
            source: "procedure-submit";
          },
          201,
          "application/json"
        >
      | TypedRpcResponse<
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
      | SharedProcedureOnErrorResponse;
    expectTypeOf<typeof procedureSubmitResponse>().toExtend<ExpectedProcedureSubmitResponse>();
    type _procedureSubmitKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof procedureSubmitResponse,
        {
          ok: true;
          title: string;
          header: string;
          session: string;
          source: "procedure-submit";
        },
        201
      >
    >;
    type _procedureSubmitKeepsValidationError = ExpectTrue<
      HasVariant<typeof procedureSubmitResponse, SharedProcedureValidationErrorResponse>
    >;
    type _procedureSubmitKeepsDefaultError = ExpectTrue<
      HasVariant<typeof procedureSubmitResponse, SharedProcedureOnErrorResponse>
    >;

    const procedureGuardedResponse = await client.api["procedure-guarded"]
      ._userId("procedure-user")
      .$get({
        url: { query: { includeDrafts: "true" } },
        requestHeaders: {
          headers: {
            "x-demo-user": "procedure-user",
            "x-demo-role": "editor",
          },
        },
      });
    type ExpectedProcedureGuardedResponse =
      | TypedRpcResponse<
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
      | TypedRpcResponse<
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
      | TypedRpcResponse<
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
      | TypedRpcResponse<
          {
            error: {
              code: "UNAUTHORIZED";
              message: string;
              details?: { reason: "missing_demo_user" };
            };
          },
          401,
          "application/json"
        >
      | TypedRpcResponse<
          {
            error: {
              code: "FORBIDDEN";
              message: string;
              details?: { reason: "suspended_account" };
            };
          },
          403,
          "application/json"
        >
      | TypedRpcResponse<
          {
            error: {
              code: "FORBIDDEN";
              message: string;
              details?: { reason: "editor_only" };
            };
          },
          403,
          "application/json"
        >
      | TypedRpcResponse<
          {
            error: {
              code: "PLAN_REQUIRED";
              message: string;
              details?: { reason: "plan_upgrade_required" };
            };
          },
          402,
          "application/json"
        >;
    expectTypeOf<typeof procedureGuardedResponse>().toExtend<ExpectedProcedureGuardedResponse>();
    type _procedureGuardedKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof procedureGuardedResponse,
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
        200
      >
    >;
    type _procedureGuardedKeepsValidationError = ExpectTrue<
      HasStatus<typeof procedureGuardedResponse, 400>
    >;
    type _procedureGuardedKeepsUnauthorized = ExpectTrue<
      HasResponseVariant<
        typeof procedureGuardedResponse,
        {
          error: {
            code: "UNAUTHORIZED";
            message: string;
            details?: { reason: "missing_demo_user" };
          };
        },
        401
      >
    >;
    type _procedureGuardedKeepsSuspendedForbidden = ExpectTrue<
      HasResponseVariant<
        typeof procedureGuardedResponse,
        {
          error: {
            code: "FORBIDDEN";
            message: string;
            details?: { reason: "suspended_account" };
          };
        },
        403
      >
    >;
    type _procedureGuardedKeepsEditorForbidden = ExpectTrue<
      HasResponseVariant<
        typeof procedureGuardedResponse,
        {
          error: {
            code: "FORBIDDEN";
            message: string;
            details?: { reason: "editor_only" };
          };
        },
        403
      >
    >;
    type _procedureGuardedKeepsPlanRequired = ExpectTrue<
      HasResponseVariant<
        typeof procedureGuardedResponse,
        {
          error: {
            code: "PLAN_REQUIRED";
            message: string;
            details?: { reason: "plan_upgrade_required" };
          };
        },
        402
      >
    >;

    const procedureInvalidOutputResponse = await client.api["procedure-invalid-output"].$get();
    type ExpectedProcedureInvalidOutputResponse =
      | TypedRpcResponse<
          {
            ok: true;
            source: "procedure-invalid-output";
            result: string;
          },
          200,
          "application/json"
        >
      | TypedRpcResponse<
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
      | SharedProcedureValidationErrorResponse;
    expectTypeOf<
      typeof procedureInvalidOutputResponse
    >().toExtend<ExpectedProcedureInvalidOutputResponse>();
    type _procedureInvalidOutputKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof procedureInvalidOutputResponse,
        {
          ok: true;
          source: "procedure-invalid-output";
          result: string;
        },
        200
      >
    >;
    type _procedureInvalidOutputKeepsValidationError = ExpectTrue<
      HasVariant<typeof procedureInvalidOutputResponse, SharedProcedureValidationErrorResponse>
    >;
    type _procedureInvalidOutputKeepsOutputValidationError = ExpectTrue<
      HasVariant<typeof procedureInvalidOutputResponse, SharedProcedureOnErrorResponse>
    >;

    const procedureFormDataResponse = await client.api["procedure-form-data"].$post({
      body: { formData: new FormData() },
    });
    type ExpectedProcedureFormDataResponse =
      | TypedRpcResponse<
          {
            ok: true;
            displayName: string;
            filename: string;
            tags: (string | null)[];
            source: "procedure-form-data";
          },
          200,
          "application/json"
        >
      | TypedRpcResponse<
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
      | SharedProcedureOnErrorResponse;
    expectTypeOf<typeof procedureFormDataResponse>().toExtend<ExpectedProcedureFormDataResponse>();
    type _procedureFormDataKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof procedureFormDataResponse,
        {
          ok: true;
          displayName: string;
          filename: string;
          tags: (string | null)[];
          source: "procedure-form-data";
        },
        200
      >
    >;
    type _procedureFormDataKeepsValidationError = ExpectTrue<
      HasVariant<typeof procedureFormDataResponse, SharedProcedureValidationErrorResponse>
    >;
    type _procedureFormDataKeepsDefaultError = ExpectTrue<
      HasVariant<typeof procedureFormDataResponse, SharedProcedureOnErrorResponse>
    >;

    const procedureFileDownloadResponse = await client.api["procedure-file-download"].$get();
    type ExpectedProcedureFileDownloadResponse =
      | TypedRpcResponse<string, 200, "text/csv">
      | SharedProcedureValidationErrorResponse
      | SharedProcedureOnErrorResponse;
    expectTypeOf<
      typeof procedureFileDownloadResponse
    >().toExtend<ExpectedProcedureFileDownloadResponse>();
    type _procedureFileDownloadKeepsSuccess = ExpectTrue<
      HasResponseVariant<typeof procedureFileDownloadResponse, string, 200, "text/csv">
    >;
    const procedureValidationBranchResponse = await client.api["procedure-validation-branch"].$get({
      url: { query: { page: "1" } },
    });
    type ExpectedProcedureValidationBranchResponse =
      | TypedRpcResponse<
          {
            ok: true;
            source: "procedure-validation-branch";
            page: number | null;
          },
          200,
          "application/json"
        >
      | TypedRpcResponse<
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
      | TypedRpcResponse<
          {
            ok: false;
            source: "procedure-validation-branch";
            target: "query";
            issueCount: number | null;
            receivedPage?: string;
          },
          HttpStatusCode,
          ContentType
        >
      | SharedProcedureOnErrorResponse;
    expectTypeOf<
      typeof procedureValidationBranchResponse
    >().toExtend<ExpectedProcedureValidationBranchResponse>();
    type _procedureValidationBranchKeepsSuccess = ExpectTrue<
      HasStatus<typeof procedureValidationBranchResponse, 200>
    >;
    type _procedureValidationBranchKeepsValidationError = ExpectTrue<
      HasStatus<typeof procedureValidationBranchResponse, 400>
    >;
    type _procedureValidationBranchKeepsCustomValidationBranch = ExpectTrue<
      HasJsonVariant<
        typeof procedureValidationBranchResponse,
        {
          ok: false;
          source: "procedure-validation-branch";
          target: "query";
          issueCount: number | null;
          receivedPage?: string;
        }
      >
    >;

    type RedirectGet = (typeof client.api)["redirect-me"]["$get"];
    type RedirectResponse = Awaited<ReturnType<RedirectGet>>;
    type _redirectResponseKeepsRedirect = ExpectTrue<
      HasResponseVariant<RedirectResponse, undefined, 307, "">
    >;
    type _redirectResponseKeepsDefaultError = ExpectTrue<
      HasVariant<RedirectResponse, SharedProcedureOnErrorResponse>
    >;
  });

  it("rejects invalid generated RPC inputs at compile time", () => {
    type NativeDynamicArg = Parameters<(typeof client.api)["next-native"]["_itemId"]>[0];
    expectTypeOf<NativeDynamicArg>().toEqualTypeOf<string | number>();

    client.api.users._userId("demo-user").$url({
      query: { includePosts: "false" },
    });

    client.api["next-native"]._itemId("native-item").$url({
      query: { filter: "recent" },
    });

    client.api["next-native"]._itemId("native-item").$url({
      // @ts-expect-error native route query should follow its exported Query type
      query: { filter: 123 },
    });

    client.api.users
      ._userId("demo-user")
      // @ts-expect-error invalid users query literal should be rejected
      .$url({ query: { includePosts: "maybe" } });

    void client.api.posts.$post({
      body: { json: { title: "ok" } },
    });

    // @ts-expect-error post body is required for the generated POST route
    void client.api.posts.$post();

    // @ts-expect-error post body title must be a string
    void client.api.posts.$post({ body: { json: { title: 123 } } });

    void client.api["request-meta"].$get({
      requestHeaders: {
        headers: { "x-integration-test": "header-ok" },
        cookies: { session: "cookie-ok" },
      },
    });

    void client.api["request-meta"].$get({
      // @ts-expect-error request-meta requires both validated headers and cookies
      requestHeaders: { headers: { "x-integration-test": "header-ok" } },
    });

    const managedClient = createRpcClient<PathStructure>(baseUrl, {
      fetch: async () => new Response("{}"),
    });
    void managedClient.api["request-meta"].$get({
      requestHeaders: { headers: { "x-integration-test": "header-ok" } },
    });

    const managedTestClient = createRpcTestClient<PathStructure>([]);
    void managedTestClient.api["request-meta"].$get({
      requestHeaders: { headers: { "x-integration-test": "header-ok" } },
    });
    void managedTestClient.api["request-meta"]
      .$get({
        requestHeaders: {
          headers: { "x-integration-test": "header-ok" },
          // @ts-expect-error managed test clients do not accept cookie arguments
          cookies: { session: "ignored" },
        },
      })
      .catch(() => {});
    const explicitTestClient = createRpcTestClient<PathStructure>([], { cookieMode: "explicit" });
    void explicitTestClient.api["request-meta"].$get({
      // @ts-expect-error explicit test clients require cookie arguments
      requestHeaders: { headers: { "x-integration-test": "header-ok" } },
    });

    const clientOptions = (): RpcClientCreationOptions => ({ fetch: async () => new Response() });
    const testClientOptions = (): RpcTestClientOptions => ({ baseUrl });
    const unknownModeClient = createRpcClient<PathStructure>(baseUrl, clientOptions());
    const unknownModeTestClient = createRpcTestClient<PathStructure>([], testClientOptions());
    for (const unknownClient of [unknownModeClient, unknownModeTestClient]) {
      void unknownClient.api["request-meta"].$get({
        // @ts-expect-error cookie input is required when the mode may be explicit
        requestHeaders: { headers: { "x-integration-test": "header-ok" } },
      });
      void unknownClient.api["request-meta"]
        .$get({
          requestHeaders: {
            headers: { "x-integration-test": "header-ok" },
            cookies: { session: "explicit-value" },
          },
        })
        .catch(() => {});
    }
    void managedClient.api["request-meta"]
      .$get({
        requestHeaders: {
          headers: { "x-integration-test": "header-ok" },
          // @ts-expect-error managed cookies are supplied by the transport
          cookies: { session: "ignored" },
        },
      })
      .catch(() => {});

    void client.api["procedure-submit"].$post({
      body: { json: { title: "ok" } },
      requestHeaders: {
        headers: { "x-procedure-test": "header-ok" },
        cookies: { session: "cookie-ok" },
      },
    });

    client.api["procedure-contract"]._userId("procedure-user").$url({
      query: { includePosts: "false" },
    });

    void client.api["procedure-contract"]._userId("procedure-user").$get();

    void client.api["procedure-contract"]
      ._userId("procedure-user")
      // @ts-expect-error GET procedure routes must not accept request bodies
      .$get({ body: { json: { title: "invalid" } } });

    void client.api["procedure-form-data"].$post({
      body: { formData: new FormData() },
    });

    void client.api["procedure-form-data"].$post({
      // @ts-expect-error procedure-form-data expects multipart formData, not json
      body: { json: { displayName: "invalid" } },
    });

    client.api["procedure-contract"]
      ._userId("procedure-user")
      // @ts-expect-error invalid procedure query literal should be rejected
      .$url({ query: { includePosts: "maybe" } });

    client.api["procedure-validation-branch"].$url({
      query: { page: "1" },
    });

    void client.api["procedure-guarded"]._userId("procedure-user").$get({
      requestHeaders: {
        headers: {
          "x-demo-user": "procedure-user",
          "x-demo-role": "reader",
        },
      },
    });

    client.api["procedure-guarded"]._userId("procedure-user").$url({
      query: { includeDrafts: "false" },
    });

    void client.api["procedure-guarded"]._userId("procedure-user").$get({
      requestHeaders: {
        headers: {
          "x-demo-user": "procedure-user",
          // @ts-expect-error invalid guarded procedure header literal should be rejected
          "x-demo-role": "owner",
        },
      },
    });

    client.patterns["catch-all"].___parts(["alpha"]);

    // @ts-expect-error catch-all segments must be non-empty
    client.patterns["catch-all"].___parts([]);

    client.patterns.search.$url({
      query: { q: "typed-page-query" },
    });

    client.patterns.search.$url({
      query: { q: ["typed-page-query"] },
    });

    client.patterns.search.$url({
      // @ts-expect-error page query values should follow the inferred page query schema input
      query: { q: 123 },
    });

    client.patterns["native-query"].$url({
      query: { term: "typed-native-page-query", page: "2" },
    });

    client.patterns["native-query"].$url({
      query: { term: ["typed-native-page-query"] },
    });

    client.patterns["native-query"].$url({
      // @ts-expect-error native page query should follow its exported Query type
      query: { page: 2 },
    });

    client.patterns["inferred-query"].$url({
      query: { foo: "typed-inferred-page-query" },
    });

    client.patterns["inferred-query"].$url({
      // @ts-expect-error inferred page query should follow the searchParams prop type
      query: { foo: 2 },
    });

    client.feed.$url();

    client.feed.$url({
      // @ts-expect-error pages without inferred query should not accept query input
      query: { q: "not-accepted" },
    });
  });
});
