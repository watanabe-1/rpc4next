import { expect, test } from "@playwright/test";

test.describe("integration next-app rpc4next browser client e2e", () => {
  test("generated client performs live GET and POST requests in the browser", async ({ page }) => {
    await page.goto("/e2e-client");

    await expect(page.getByRole("heading", { name: "rpc4next browser client e2e" })).toBeVisible();

    await page.getByRole("button", { name: "call users" }).click();
    await expect(page.getByTestId("users-result")).toHaveText(
      JSON.stringify({
        ok: true,
        status: 200,
        body: {
          ok: true,
          userId: "browser-user",
          includePosts: true,
        },
      }),
    );

    await page.getByRole("button", { name: "call posts" }).click();
    await expect(page.getByTestId("posts-result")).toHaveText(
      JSON.stringify({
        ok: true,
        status: 201,
        body: {
          ok: true,
          title: "browser-title",
        },
      }),
    );
  });

  test("generated client sends browser headers and surfaces validation errors", async ({
    page,
    context,
  }) => {
    await context.addCookies([
      { name: "session", value: "browser-session", url: "http://127.0.0.1:3100" },
    ]);
    await page.goto("/e2e-client");

    await page.getByRole("button", { name: "call request-meta" }).click();
    await expect(page.getByTestId("request-meta-result")).toHaveText(
      JSON.stringify({
        ok: true,
        status: 200,
        body: {
          header: "browser-header",
          session: "browser-session",
        },
      }),
    );

    await page.getByRole("button", { name: "call invalid users" }).click();
    await expect(page.getByTestId("invalid-users-result")).toContainText('"status":400');
    await expect(page.getByTestId("invalid-users-result")).toContainText('"code":"BAD_REQUEST"');
    await expect(page.getByTestId("invalid-users-result")).toContainText("includePosts");
  });

  test("managed cookies must exist in the browser store", async ({ page }) => {
    await page.goto("/e2e-client");
    await page.getByRole("button", { name: "call request-meta" }).click();
    await expect(page.getByTestId("request-meta-result")).toContainText('"status":400');
  });

  test("generated client handles guarded procedure success and typed forbidden envelopes", async ({
    page,
  }) => {
    await page.goto("/e2e-client");

    await page.getByRole("button", { name: "call guarded procedure" }).click();
    await expect(page.getByTestId("procedure-guarded-message")).toHaveText(
      "User browser-user: editor, pro plan",
    );
    await expect(page.getByTestId("procedure-guarded-result")).toHaveText(
      JSON.stringify({
        ok: true,
        status: 200,
        body: {
          ok: true,
          userId: "browser-user",
          includeDrafts: true,
          role: "editor",
          organizationId: "demo-org",
          plan: "pro",
          source: "procedure-guarded",
          requestId: "guarded:browser-user",
          traceId: "trace-browser",
        },
      }),
    );

    await page.getByRole("button", { name: "call forbidden procedure" }).click();
    await expect(page.getByTestId("procedure-forbidden-message")).toHaveText(
      "Access denied: editor_only",
    );
    await expect(page.getByTestId("procedure-forbidden-result")).toContainText('"status":403');
    await expect(page.getByTestId("procedure-forbidden-result")).toContainText(
      '"code":"FORBIDDEN"',
    );
    await expect(page.getByTestId("procedure-forbidden-result")).toContainText("editor_only");
  });
});
