import { createRpcTestClient } from "rpc4next/client/test";
import { describe, expect, it } from "vitest";

import type { PathStructure } from "../../generated/rpc";
import { testRoutes } from "../../generated/rpc-test-manifest";

const baseUrl = "http://127.0.0.1:3000";

describe("Test client route dispatch", () => {
  const client = createRpcTestClient<PathStructure>(testRoutes, { baseUrl });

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
});
