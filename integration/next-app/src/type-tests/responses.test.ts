import type { TypedRpcResponse } from "rpc4next/client";
import type { ContentType, HttpStatusCode } from "rpc4next/server";
import { describe, expectTypeOf, it } from "vitest";

import {
  client,
  type ExpectTrue,
  type HasVariant,
  type HasResponseVariant,
  type SharedProcedureOnErrorResponse,
  type SharedProcedureValidationErrorResponse,
} from "./fixtures";

describe("Route response types", () => {
  it("infers native NextResponse handlers", async () => {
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
  });

  it("keeps native Response.json broad", async () => {
    const nativeResponseJson = await client.api["next-native-response"].$get();
    expectTypeOf(nativeResponseJson).toExtend<
      TypedRpcResponse<unknown, HttpStatusCode, ContentType>
    >();
  });

  it("infers explicitly validated output", async () => {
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
  });

  it("preserves contract success and shared errors", async () => {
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
  });

  it("narrows a user response after checking ok", async () => {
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
  });

  it("narrows a created post after checking ok", async () => {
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
  });

  it("narrows request metadata after checking ok", async () => {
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
  });

  it("keeps the redirect status and shared errors", () => {
    type RedirectGet = (typeof client.api)["redirect-me"]["$get"];
    type RedirectResponse = Awaited<ReturnType<RedirectGet>>;
    expectTypeOf<HasResponseVariant<RedirectResponse, undefined, 307, "">>().toEqualTypeOf<true>();
    expectTypeOf<
      HasVariant<RedirectResponse, SharedProcedureOnErrorResponse>
    >().toEqualTypeOf<true>();
  });
});
