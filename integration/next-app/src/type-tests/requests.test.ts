import { describe, expectTypeOf, it } from "vitest";

import {
  client,
  type SearchPageQuery,
  type NativePageQuery,
  type InferredPageQuery,
  type NativeRouteQuery,
  type IncludePostsQuery,
  type IncludeDraftsQuery,
} from "./fixtures";

describe("Generated request signatures", () => {
  it("infers native and procedure route URLs", () => {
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
  });

  it("infers page URLs from declared and inferred queries", () => {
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
  });

  it("requires the declared JSON, headers, cookies and form data", () => {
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
    expectTypeOf<PostsArg>().toExtend<ExpectedPostsArg>();
    expectTypeOf<ExpectedPostsArg>().toExtend<PostsArg>();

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
  });
});
