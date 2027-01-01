import { createRpcClient, type RpcClientCreationOptions } from "rpc4next/client";
import { createRpcTestClient, type RpcTestClientOptions } from "rpc4next/client/test";
import { expectTypeOf } from "vitest";

import type { PathStructure } from "../generated/rpc";
import { baseUrl, client } from "./fixtures";

// Typecheck these calls without sending deliberately invalid requests.
const _checkDynamicParameters = () => {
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
};

const _checkRequestMetadata = () => {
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
};

const _checkCookieModes = () => {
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
};

const _checkProcedureInputs = () => {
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
};

const _checkPageQueries = () => {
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
};
