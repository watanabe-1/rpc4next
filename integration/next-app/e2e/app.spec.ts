import { expect, test } from "@playwright/test";
import { createRpcClient } from "rpc4next/client";

import type { PathStructure } from "../src/generated/rpc";

test.describe("integration next-app e2e", () => {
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

  for (const [key, encoded, label] of [
    ["a#b", "a%23b", "hash"],
    ["a?b", "a%3Fb", "question"],
    ["100%", "100%25", "percent"],
    ["a b", "a%20b", "space"],
    ["日本語", "%E6%97%A5%E6%9C%AC%E8%AA%9E", "unicode"],
    ["a/b", "a%2Fb", "slash"],
    ["a%2523b", "a%2523b", "encoded-hash"],
    ["%5Fa%2523b", "_a%2523b", "underscore-encoded-hash"],
  ] as const) {
    test(`generated static URL reaches the ${label} page`, async ({ page }) => {
      const client = createRpcClient<PathStructure>("http://127.0.0.1:3100");
      const url = client["static-encoding"][key].$url({ hash: "section" });

      expect(url.relativePath).toBe(`/static-encoding/${encoded}#section`);
      const response = await page.goto(url.path);
      expect(response?.status()).toBe(200);
      await expect(page.getByText(`static-encoding:${label}`, { exact: true })).toBeVisible();
      expect(new URL(page.url()).pathname).toBe(`/static-encoding/${encoded}`);
      expect(new URL(page.url()).search).toBe("");
      expect(new URL(page.url()).hash).toBe("#section");
    });
  }

  test("page procedure separates the static question mark from repeated query keys", async ({
    page,
  }) => {
    await page.goto("/static-encoding/a%3Fb?tag=first&tag=a%3Fb%23%25#section");

    await expect(page.getByTestId("page-request")).toHaveText(
      JSON.stringify({
        pathname: "/static-encoding/a%3Fb",
        searchParams: [
          ["tag", "first"],
          ["tag", "a?b#%"],
        ],
        hash: "",
      }),
    );
  });

  test("home page renders generated rpc url", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "rpc4next integration app" })).toBeVisible();
    await expect(page.getByText("/api/users/demo-user?includePosts=true")).toBeVisible();
  });

  test("dynamic photo route renders segment params", async ({ page }) => {
    await page.goto("/photo/demo-photo");

    await expect(page.getByText("photo:demo-photo")).toBeVisible();
  });

  test("interception retains parent params and builds the request for the target URL", async ({
    page,
  }) => {
    await page.goto("/contexts/acme/feed");
    await page.getByRole("link", { name: "Open intercepted photo" }).click();
    await expect(page.getByTestId("intercept-result")).toHaveText(
      JSON.stringify({
        pathname: "/contexts/photo/demo",
        params: { tenant: "acme", id: "demo" },
      }),
    );
    await expect(page).toHaveURL(/\/contexts\/photo\/demo$/);
  });

  test("nested dynamic route renders both params", async ({ page }) => {
    await page.goto("/photo/demo-photo/comments/demo-comment");

    await expect(page.getByText("photo-comment:demo-photo/demo-comment")).toBeVisible();
  });

  test("dynamic API route returns validated query and params", async ({ request }) => {
    const response = await request.get("/api/users/e2e-user?includePosts=true");

    expect(response.ok()).toBe(true);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      userId: "e2e-user",
      includePosts: true,
    });
  });

  test("procedure examples page renders the procedure-first walkthrough", async ({ page }) => {
    await page.goto("/procedure-examples");

    await expect(page.getByRole("heading", { name: "Procedure examples" })).toBeVisible();
    await expect(
      page.getByText("This page calls the live integration routes through"),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Narrow procedure GET" })).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "POST with typed body, headers, and cookies",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Shared guardedRouteProcedure adds richer error unions",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Custom validation branch via raw NextResponse.json(...)",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Plain Response.json route stays broad",
      }),
    ).toBeVisible();
    await expect(page.getByText('"source": "procedure-validation-branch"')).toBeVisible();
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

  test("response page renders typed success, error branches, and file download metadata", async ({
    page,
  }) => {
    await page.goto("/response-handling");

    await expect(
      page.getByText("User demo-user: posts true, source procedure-contract"),
    ).toBeVisible();
    await expect(page.getByText("FORBIDDEN: defaults_formatter", { exact: true })).toBeVisible();
    await expect(page.getByText("User demo-user: editor, pro plan, drafts true")).toBeVisible();
    await expect(page.getByText("Access denied: editor_only", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Upgrade required: plan_upgrade_required", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "File download response" })).toBeVisible();
    await expect(page.getByText(/users\.csv/)).toBeVisible();
    await expect(page.getByText('"contentType": "text/csv"')).toBeVisible();
    await expect(page.getByText('"text": "id,name\\n1,Ada"')).toBeVisible();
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

  test("pattern routes resolve dynamic and catch-all params", async ({ page }) => {
    await page.goto("/patterns/dynamic/books/ts-guide");

    await expect(page.getByText("nested-dynamic:books/ts-guide")).toBeVisible();

    await page.goto("/patterns/catch-all/alpha/beta");
    await expect(page.getByText("catch-all:alpha/beta")).toBeVisible();

    await page.goto("/patterns/optional-catch-all");
    await expect(page.getByText("optional-catch-all:root")).toBeVisible();

    await page.goto("/patterns/optional-catch-all/one/two");
    await expect(page.getByText("optional-catch-all:one/two")).toBeVisible();
  });

  test("shared route-group prefixes resolve parent and child generated URLs", async ({ page }) => {
    const client = createRpcClient<PathStructure>("http://127.0.0.1:3100");
    await page.goto(client.users.$url({ query: { filter: "active" } }).relativePath);
    await expect(page.getByText("grouped-users:active")).toBeVisible();

    await page.goto(client.users._id("demo-user").$url().relativePath);
    await expect(page.getByText("grouped-user:demo-user")).toBeVisible();
  });

  test("pattern routes expose grouped and parallel branches on public urls", async ({ page }) => {
    await page.goto("/patterns/reports");
    await expect(page.getByText("grouped-pattern")).toBeVisible();

    await page.goto("/patterns/parallel");
    await expect(page.getByText("parallel-pattern-index")).toBeVisible();
    await expect(page.getByText("analytics-default")).toBeVisible();
    await expect(page.getByText("team-default")).toBeVisible();

    const client = createRpcClient<PathStructure>("http://127.0.0.1:3100");
    await page.goto(client.patterns["%5Fescaped"].$url().relativePath);
    await expect(page.getByText("escaped-underscore-pattern")).toBeVisible();

    await page.goto(client.patterns["%E3%81%ZZ"].$url().relativePath);
    await expect(page.getByText("malformed-encoded-pattern")).toBeVisible();
  });

  test("parallel child routes resolve on direct navigation with default slot fallbacks", async ({
    page,
  }) => {
    await page.goto("/patterns/parallel/views");
    await expect(page.getByText("parallel-analytics-views")).toBeVisible();
    await expect(page.getByText("parallel-children-default")).toBeVisible();
    await expect(page.getByText("team-default")).toBeVisible();

    await page.goto("/patterns/parallel/members");
    await expect(page.getByText("parallel-team-members")).toBeVisible();
    await expect(page.getByText("parallel-children-default")).toBeVisible();
    await expect(page.getByText("analytics-default")).toBeVisible();
  });

  test("procedure page routes read validated searchParams", async ({ page }) => {
    await page.goto("/patterns/search?q=playwright");

    await expect(page.getByText("search:playwright")).toBeVisible();
  });

  test("native page routes read exported query searchParams", async ({ page }) => {
    await page.goto("/patterns/native-query?term=playwright&page=2");

    await expect(page.getByText("native-query:playwright:2")).toBeVisible();
  });

  test("page terminal can render a client component with server data", async ({ page }) => {
    await page.goto("/patterns/client-page?label=playwright");

    await expect(page.getByText("client-page:playwright")).toBeVisible();

    const countButton = page.getByRole("button", { name: "count:1" });
    await expect(countButton).toBeVisible();

    await countButton.click();
    await expect(page.getByRole("button", { name: "count:2" })).toBeVisible();
  });

  test("page input validation hooks render their result before shared hooks", async ({ page }) => {
    await page.goto("/patterns/page-helpers?mode=invalid");
    await expect(page.getByText("page-input-validation", { exact: true })).toBeVisible();
  });

  test("page input validation hooks preserve redirects and notFound", async ({ page }) => {
    await page.goto("/patterns/page-helpers?mode=validation-redirect");
    await expect(page).toHaveURL("/feed");
    await expect(page.getByText("feed-page")).toBeVisible();
    const response = await page.goto("/patterns/page-helpers?mode=validation-not-found");
    expect(response?.status()).toBe(404);
  });

  for (const mode of ["validation-error", "validation-undefined"]) {
    test(`page input hook ${mode} uses onError`, async ({ page }) => {
      await page.goto(`/patterns/page-helpers?mode=${mode}`);
      await expect(page.getByText("page-helper-error", { exact: true })).toBeVisible();
    });
  }

  test("page procedure defaults expose page navigation helpers", async ({ page }) => {
    await page.goto("/patterns/page-helpers");
    await expect(page.getByText("page-helper:render")).toBeVisible();

    await page.goto("/patterns/page-helpers?mode=redirect");
    await expect(page).toHaveURL("/feed");
    await expect(page.getByText("feed-page")).toBeVisible();

    await page.goto("/patterns/page-helpers?mode=error");
    await expect(page.getByText("page-helper-error")).toBeVisible();

    const notFoundResponse = await page.goto("/patterns/page-helpers?mode=not-found");
    expect(notFoundResponse?.status()).toBe(404);
  });
});
