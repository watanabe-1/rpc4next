import { createRpcClient } from "rpc4next/client";
import {
  createRpcTestClient,
  createRpcTestPageClient,
  createRpcTestPageFileClient,
} from "rpc4next/client/test";
import { describe, expect, it } from "vitest";

import type { PathStructure } from "./generated/rpc";
import { testPages, testRoutes } from "./generated/rpc-test-manifest";

type UrlExpectation = {
  path: string;
  relativePath: string;
  pathname: string;
  params: Record<string, string | string[] | undefined>;
};

type FetchCall = {
  input: RequestInfo | URL;
  init?: RequestInit;
};

const baseUrl = "http://127.0.0.1:3000";
const requestInputToString = (input: RequestInfo | URL) =>
  typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

describe("integration next-app generated PathStructure runtime behavior", () => {
  describe("$url", () => {
    const client = createRpcClient<PathStructure>(baseUrl);

    const cases: Array<{
      name: string;
      actual: () => UrlExpectation;
      expected: UrlExpectation;
    }> = [
      {
        name: "dynamic API route with query",
        actual: () =>
          client.api.users._userId("demo-user").$url({
            query: { includePosts: "true" },
          }),
        expected: {
          path: `${baseUrl}/api/users/demo-user?includePosts=true`,
          relativePath: "/api/users/demo-user?includePosts=true",
          pathname: "/api/users/[userId]",
          params: { userId: "demo-user" },
        },
      },
      {
        name: "static API route",
        actual: () => client.api.posts.$url(),
        expected: {
          path: `${baseUrl}/api/posts`,
          relativePath: "/api/posts",
          pathname: "/api/posts",
          params: {},
        },
      },
      {
        name: "top-level static page route",
        actual: () => client.feed.$url(),
        expected: {
          path: `${baseUrl}/feed`,
          relativePath: "/feed",
          pathname: "/feed",
          params: {},
        },
      },
      {
        name: "procedure page route with typed query",
        actual: () => client.patterns.search.$url({ query: { q: "runtime" } }),
        expected: {
          path: `${baseUrl}/patterns/search?q=runtime`,
          relativePath: "/patterns/search?q=runtime",
          pathname: "/patterns/search",
          params: {},
        },
      },
      {
        name: "native page route with exported query type",
        actual: () =>
          client.patterns["native-query"].$url({ query: { term: "runtime", page: "2" } }),
        expected: {
          path: `${baseUrl}/patterns/native-query?term=runtime&page=2`,
          relativePath: "/patterns/native-query?term=runtime&page=2",
          pathname: "/patterns/native-query",
          params: {},
        },
      },
      {
        name: "native page route with inferred searchParams query type",
        actual: () => client.patterns["inferred-query"].$url({ query: { foo: "runtime" } }),
        expected: {
          path: `${baseUrl}/patterns/inferred-query?foo=runtime`,
          relativePath: "/patterns/inferred-query?foo=runtime",
          pathname: "/patterns/inferred-query",
          params: {},
        },
      },
      {
        name: "native API route with params and exported query type",
        actual: () =>
          client.api["next-native"]._itemId("native-item").$url({
            query: { filter: "recent" },
          }),
        expected: {
          path: `${baseUrl}/api/next-native/native-item?filter=recent`,
          relativePath: "/api/next-native/native-item?filter=recent",
          pathname: "/api/next-native/[itemId]",
          params: { itemId: "native-item" },
        },
      },
      {
        name: "nested dynamic page route",
        actual: () => client.photo._id("photo-1").comments._commentId("c-9").$url(),
        expected: {
          path: `${baseUrl}/photo/photo-1/comments/c-9`,
          relativePath: "/photo/photo-1/comments/c-9",
          pathname: "/photo/[id]/comments/[commentId]",
          params: { id: "photo-1", commentId: "c-9" },
        },
      },
      {
        name: "catch-all page route",
        actual: () => client.patterns["catch-all"].___parts(["alpha", "beta"]).$url(),
        expected: {
          path: `${baseUrl}/patterns/catch-all/alpha/beta`,
          relativePath: "/patterns/catch-all/alpha/beta",
          pathname: "/patterns/catch-all/[...parts]",
          params: { parts: ["alpha", "beta"] },
        },
      },
      {
        name: "single dynamic page route",
        actual: () => client.patterns.dynamic._category("hello-world").$url(),
        expected: {
          path: `${baseUrl}/patterns/dynamic/hello-world`,
          relativePath: "/patterns/dynamic/hello-world",
          pathname: "/patterns/dynamic/[category]",
          params: { category: "hello-world" },
        },
      },
      {
        name: "nested dynamic page route under patterns",
        actual: () => client.patterns.dynamic._category("books")._item("ts-guide").$url(),
        expected: {
          path: `${baseUrl}/patterns/dynamic/books/ts-guide`,
          relativePath: "/patterns/dynamic/books/ts-guide",
          pathname: "/patterns/dynamic/[category]/[item]",
          params: { category: "books", item: "ts-guide" },
        },
      },
      {
        name: "dynamic page route with encoded params",
        actual: () =>
          client.patterns.dynamic._category("sci fi")._item("a/b").$url({ hash: "section-1" }),
        expected: {
          path: `${baseUrl}/patterns/dynamic/sci%20fi/a%2Fb#section-1`,
          relativePath: "/patterns/dynamic/sci%20fi/a%2Fb#section-1",
          pathname: "/patterns/dynamic/[category]/[item]",
          params: { category: "sci fi", item: "a/b" },
        },
      },
      {
        name: "optional catch-all page route with segments",
        actual: () => client.patterns["optional-catch-all"]._____parts(["one", "two"]).$url(),
        expected: {
          path: `${baseUrl}/patterns/optional-catch-all/one/two`,
          relativePath: "/patterns/optional-catch-all/one/two",
          pathname: "/patterns/optional-catch-all/[[...parts]]",
          params: { parts: ["one", "two"] },
        },
      },
      {
        name: "grouped route flattened into public URL",
        actual: () => client.patterns.reports.$url(),
        expected: {
          path: `${baseUrl}/patterns/reports`,
          relativePath: "/patterns/reports",
          pathname: "/patterns/reports",
          params: {},
        },
      },
    ];

    for (const testCase of cases) {
      it(`builds ${testCase.name}`, () => {
        expect(testCase.actual()).toEqual(testCase.expected);
      });
    }

    it("should allow optional catch-all page routes without segments", () => {
      expect(client.patterns["optional-catch-all"]._____parts().$url()).toEqual({
        path: `${baseUrl}/patterns/optional-catch-all`,
        relativePath: "/patterns/optional-catch-all",
        pathname: "/patterns/optional-catch-all/[[...parts]]",
        params: { parts: undefined },
      });
    });

    it("should treat escaped underscore folders as static page routes", () => {
      expect(client.patterns["%5Fescaped"].$url()).toEqual({
        path: `${baseUrl}/patterns/_escaped`,
        relativePath: "/patterns/_escaped",
        pathname: "/patterns/_escaped",
        params: {},
      });
    });

    it("should preserve malformed encoded static segments as raw page routes", () => {
      expect(client.patterns["%E3%81%ZZ"].$url()).toEqual({
        path: `${baseUrl}/patterns/%E3%81%ZZ`,
        relativePath: "/patterns/%E3%81%ZZ",
        pathname: "/patterns/%E3%81%ZZ",
        params: {},
      });
    });

    it("should hide internal branches while exposing flattened parallel public routes", () => {
      expect("_private" in client.patterns).toBe(false);
      expect("@analytics" in client.patterns.parallel).toBe(false);
      expect("@team" in client.patterns.parallel).toBe(false);
      expect("@modal" in client.feed).toBe(false);
      expect("@drilldown" in client.feed).toBe(false);

      expect(client.patterns.parallel.views.$url()).toEqual({
        path: `${baseUrl}/patterns/parallel/views`,
        relativePath: "/patterns/parallel/views",
        pathname: "/patterns/parallel/views",
        params: {},
      });
      expect(client.patterns.parallel.members.$url()).toEqual({
        path: `${baseUrl}/patterns/parallel/members`,
        relativePath: "/patterns/parallel/members",
        pathname: "/patterns/parallel/members",
        params: {},
      });
    });
  });

  describe("fetch", () => {
    it("calls GET against the generated dynamic API route", async () => {
      const calls: FetchCall[] = [];
      const client = createRpcClient<PathStructure>(baseUrl, {
        fetch: async (input, init) => {
          calls.push({ input, init });

          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        },
      });

      const response = await client.api.users
        ._userId("smoke-user")
        .$get({ url: { query: { includePosts: "false" } } });

      expect(response.status).toBe(200);
      expect(calls).toHaveLength(1);
      expect(calls[0]?.input ? requestInputToString(calls[0].input) : undefined).toBe(
        `${baseUrl}/api/users/smoke-user?includePosts=false`,
      );
      expect(calls[0]?.init?.method).toBe("GET");
    });

    it("encodes dynamic API params before issuing GET requests", async () => {
      const calls: FetchCall[] = [];
      const client = createRpcClient<PathStructure>(baseUrl, {
        fetch: async (input, init) => {
          calls.push({ input, init });

          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        },
      });

      const response = await client.api.users
        ._userId("user with/slash")
        .$get({ url: { query: { includePosts: "true" } } });

      expect(response.status).toBe(200);
      expect(calls).toHaveLength(1);
      expect(calls[0]?.input ? requestInputToString(calls[0].input) : undefined).toBe(
        `${baseUrl}/api/users/user%20with%2Fslash?includePosts=true`,
      );
      expect(calls[0]?.init?.method).toBe("GET");
    });

    it("calls POST against the generated static API route with JSON body", async () => {
      const calls: FetchCall[] = [];
      const client = createRpcClient<PathStructure>(baseUrl, {
        fetch: async (input, init) => {
          calls.push({ input, init });

          return new Response(JSON.stringify({ ok: true }), {
            status: 201,
            headers: { "content-type": "application/json" },
          });
        },
      });

      const response = await client.api.posts.$post({
        body: { json: { title: "runtime test" } },
      });

      expect(response.status).toBe(201);
      expect(calls).toHaveLength(1);
      expect(calls[0]?.input ? requestInputToString(calls[0].input) : undefined).toBe(
        `${baseUrl}/api/posts`,
      );
      expect(calls[0]?.init?.method).toBe("POST");
      expect(calls[0]?.init?.body).toBe('{"title":"runtime test"}');
    });
  });

  describe("generated test routes", () => {
    const client = createRpcTestClient<PathStructure>(testRoutes, { baseUrl });
    const pageClient = createRpcTestPageClient<PathStructure>(testPages, { baseUrl });

    it("uses managed cookies from the test transport and rejects cookie call arguments", async () => {
      const managed = createRpcTestClient<PathStructure>(testRoutes, {
        baseUrl,
        cookieMode: "managed",
        init: { headers: { Cookie: "session=transport" } },
      });
      const args = {
        requestHeaders: {
          headers: { "x-integration-test": "test" },
        },
      };
      const response = await managed.api["request-meta"].$get(args);
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ header: "test", session: "transport" });

      await expect(
        managed.api["request-meta"].$get({
          // @ts-expect-error exercise legacy JavaScript cookie arguments at runtime
          requestHeaders: { ...args.requestHeaders, cookies: { session: "ignored" } },
        }),
      ).rejects.toThrow('Cookie arguments are not supported in "managed" mode');

      const noCookie = createRpcTestClient<PathStructure>(testRoutes, {
        baseUrl,
        cookieMode: "managed",
      });
      expect((await noCookie.api["request-meta"].$get(args)).status).toBe(400);
    });

    it("renders generated Japanese and space-containing static pages", async () => {
      await expect(pageClient["static-encoding"]["日本語"].$render()).resolves.toMatchObject({
        props: { children: "static-encoding:unicode" },
      });
      await expect(pageClient["static-encoding"]["a b"].$render()).resolves.toMatchObject({
        props: { children: "static-encoding:space" },
      });
    });

    it.each<{ parts: [string, ...string[]] }>([
      { parts: ["a"] },
      { parts: ["a", "b"] },
      { parts: ["a/b"] },
    ])(
      "renders generated catch-all pages with array schema validation: $parts",
      async ({ parts }) => {
        await expect(
          pageClient.patterns["catch-all"].___parts(parts).$render(),
        ).resolves.toMatchObject({
          props: { children: ["catch-all:", parts.join("/")] },
        });
      },
    );

    it.each<{ parts?: string[] }>([
      {},
      { parts: ["a"] },
      { parts: ["a", "b"] },
      { parts: ["a/b"] },
    ])(
      "renders generated optional catch-all pages with array schema validation: $parts",
      async ({ parts }) => {
        await expect(
          pageClient.patterns["optional-catch-all"]._____parts(parts).$render(),
        ).resolves.toMatchObject({
          props: { children: ["optional-catch-all:", parts?.join("/") ?? "root"] },
        });
      },
    );

    it("dispatches generated dynamic routes to the matching Next.js handler", async () => {
      const payload = await client.api.users
        ._userId("generated-user")
        .$get()
        .then(async (response) => {
          if (!response.ok) throw new Error(String(response.status));

          return response.json();
        });

      expect(payload).toEqual({
        ok: true,
        userId: "generated-user",
        includePosts: false,
      });
    });

    it("passes generated route params, query, and request headers to procedure handlers", async () => {
      const payload = await client.api["procedure-guarded"]._userId("procedure-user").$get({
        url: { query: { includeDrafts: "true" } },
        requestHeaders: {
          headers: {
            "x-demo-user": "procedure-user",
            "x-demo-role": "editor",
            "x-demo-org": "integration-org",
            "x-demo-plan": "enterprise",
            "x-trace-id": "trace-integration-generated-routes",
          },
        },
      });

      await expect(payload.json()).resolves.toEqual({
        ok: true,
        userId: "procedure-user",
        includeDrafts: true,
        role: "editor",
        organizationId: "integration-org",
        plan: "enterprise",
        source: "procedure-guarded",
        requestId: "guarded:procedure-user",
        traceId: "trace-integration-generated-routes",
      });
    });

    it("dispatches generated POST routes with typed JSON request bodies", async () => {
      const payload = await client.api.posts
        .$post({
          body: { json: { title: "generated route body" } },
        })
        .then(async (response) => {
          if (!response.ok) throw new Error(String(response.status));

          return response.json();
        });

      expect(payload).toEqual({
        ok: true,
        title: "generated route body",
      });
    });

    it("returns method errors from generated routes that do not expose the requested method", async () => {
      const postsRoute = client.api.posts as unknown as { $get: () => Promise<Response> };
      const response = await postsRoute.$get();

      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("POST");
    });

    it("renders generated page procedures with request headers and cookies", async () => {
      const result = await pageClient["procedure-page-meta"].$render({
        url: { query: { tab: "comments" } },
        init: {
          headers: {
            "x-page-test-user": "alice",
            cookie: "session=abc",
          },
        },
      });

      expect(result).toMatchObject({
        props: {
          children: "page-meta:alice:abc:comments",
        },
      });
    });

    it("returns the page error result when generated page procedure validation fails", async () => {
      await expect(
        pageClient["procedure-page-meta"].$render({
          url: { query: { tab: "invalid" as unknown as "comments" } },
          init: {
            headers: {
              "x-page-test-user": "alice",
              cookie: "session=abc",
            },
          },
        }),
      ).resolves.toBe("page-helper-error");
    });

    it("renders a selected dynamic page when multiple sources share its URL", async () => {
      const result = await createRpcTestPageFileClient(testPages)
        .page("../../app/photo/[id]/page")
        .$render({ params: { id: "photo-1" } });

      expect(result).toMatchObject({
        props: {
          children: ["photo:", "photo-1"],
        },
      });
    });
  });
});
