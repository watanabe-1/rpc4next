import { expect, test } from "@playwright/test";

test.describe("Route inputs and responses", () => {
  test("dynamic API route returns validated query and params", async ({ request }) => {
    const response = await request.get("/api/users/e2e-user?includePosts=true");

    expect(response.ok()).toBe(true);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      userId: "e2e-user",
      includePosts: true,
    });
  });

  test("static API route accepts JSON POST bodies", async ({ request }) => {
    const response = await request.post("/api/posts", {
      data: { title: "hello from playwright" },
    });

    expect(response.status()).toBe(201);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      title: "hello from playwright",
    });
  });

  test("request metadata API route validates headers and cookies", async ({ request }) => {
    const response = await request.get("/api/request-meta", {
      headers: {
        "x-integration-test": "playwright",
        cookie: "session=e2e-session",
      },
    });

    expect(response.ok()).toBe(true);
    await expect(response.json()).resolves.toEqual({
      header: "playwright",
      session: "e2e-session",
    });
  });

  test("guarded procedure route returns success and typed forbidden errors", async ({
    request,
  }) => {
    const okResponse = await request.get("/api/procedure-guarded/e2e-user?includeDrafts=true", {
      headers: {
        "x-demo-user": "e2e-user",
        "x-demo-role": "editor",
        "x-trace-id": "trace-e2e",
      },
    });

    expect(okResponse.ok()).toBe(true);
    await expect(okResponse.json()).resolves.toEqual({
      ok: true,
      userId: "e2e-user",
      includeDrafts: true,
      role: "editor",
      organizationId: "demo-org",
      plan: "pro",
      source: "procedure-guarded",
      requestId: "guarded:e2e-user",
      traceId: "trace-e2e",
    });

    const forbiddenResponse = await request.get(
      "/api/procedure-guarded/e2e-user?includeDrafts=true",
      {
        headers: {
          "x-demo-user": "e2e-user",
        },
      },
    );

    expect(forbiddenResponse.status()).toBe(403);
    await expect(forbiddenResponse.json()).resolves.toEqual({
      error: {
        code: "FORBIDDEN",
        message: "Editor role required to include drafts.",
        details: {
          reason: "editor_only",
        },
      },
    });
  });

  test("error API route uses the custom error handler", async ({ request }) => {
    const response = await request.get("/api/error-demo");

    expect(response.status()).toBe(500);
    await expect(response.text()).resolves.toBe("handled:expected integration failure");
  });

  test("procedure response.text helper route returns plain text", async ({ request }) => {
    const response = await request.get("/api/procedure-response-text?name=playwright");

    expect(response.status()).toBe(200);
    await expect(response.text()).resolves.toBe("procedure-response-text:playwright");
  });

  test("procedure response.redirect helper route returns a redirect", async ({ request }) => {
    const response = await request.get("/api/procedure-response-redirect", {
      maxRedirects: 0,
    });

    expect(response.status()).toBe(307);
    expect(response.headers().location).toBe("http://127.0.0.1:3000/feed");
  });

  test("redirect API route returns the redirect response", async ({ request }) => {
    const response = await request.get("/api/redirect-me", {
      maxRedirects: 0,
    });

    expect(response.status()).toBe(307);
    expect(response.headers().location).toBe("http://127.0.0.1:3000/feed");
  });

  for (const [mode, status] of [
    ["redirect", 307],
    ["middleware-redirect", 307],
    ["permanent-redirect", 308],
  ] as const) {
    test(`route procedure preserves Next.js ${mode}`, async ({ request }) => {
      const response = await request.get(`/api/error-demo?mode=${mode}`, {
        maxRedirects: 0,
      });

      expect(response.status()).toBe(status);
      expect(response.headers().location).toBe("/login");
    });
  }

  test("route procedure preserves Next.js notFound", async ({ request }) => {
    const response = await request.get("/api/error-demo?mode=not-found");

    expect(response.status()).toBe(404);
  });
});
