import { expect, test } from "@playwright/test";

test.describe("Example pages", () => {
  test("home page renders generated rpc url", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "rpc4next integration app" })).toBeVisible();
    await expect(page.getByText("/api/users/demo-user?includePosts=true")).toBeVisible();
    await expect(page.getByRole("link", { name: "Handle typed responses" })).toHaveAttribute(
      "href",
      "/response-handling",
    );
    await expect(
      page.getByRole("link", { name: "Compare inferred types with live responses" }),
    ).toHaveAttribute("href", "/procedure-examples");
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

  test("procedure examples compare inferred types with live responses", async ({ page }) => {
    await page.goto("/procedure-examples");

    await expect(page.getByRole("heading", { name: "Procedure examples" })).toBeVisible();
    await expect(
      page.getByText("This page calls the live integration routes through"),
    ).toBeVisible();
    const user = page.getByRole("region", { name: "Narrow procedure GET" });
    await expect(
      user.getByText("/api/procedure-contract/demo-user?includePosts=true"),
    ).toBeVisible();
    await expect(user.getByRole("definition").first()).toHaveText("200");
    await expect(user.getByText('"includePosts": true')).toBeVisible();

    const submit = page.getByRole("region", { name: "POST with typed body, headers, and cookies" });
    await expect(submit.getByRole("definition").first()).toHaveText("201");
    await expect(submit.getByText(/\$post\(/)).toContainText('"x-procedure-test": "page-demo"');
    await expect(submit.getByText('"source": "procedure-submit"')).toContainText(
      '"session": "cookie-demo"',
    );

    const guarded = page.getByRole("region", {
      name: "Shared guardedRouteProcedure adds richer error unions",
    });
    await expect(guarded.getByText("402 PLAN_REQUIRED")).toBeVisible();
    await expect(guarded.getByRole("definition").first()).toHaveText("401");
    await expect(guarded.getByText('"code": "UNAUTHORIZED"')).toBeVisible();

    const invalid = page.getByRole("region", {
      name: "Custom validation branch via raw NextResponse.json(...)",
    });
    await expect(invalid.getByText("HttpStatusCode", { exact: true })).toBeVisible();
    await expect(invalid.getByRole("definition").first()).toHaveText("422");
    await expect(invalid.getByText('"source": "procedure-validation-branch"')).toContainText(
      '"receivedPage": "0"',
    );

    const native = page.getByRole("region", { name: "Plain Response.json route stays broad" });
    await expect(native.getByText("HttpStatusCode", { exact: true })).toBeVisible();
    await expect(native.getByRole("definition").first()).toHaveText("200");
    await expect(native.getByText('"source": "response-json"')).toBeVisible();

    const redirect = page.getByRole("region", {
      name: "Redirect helper keeps an exact redirect type",
    });
    await expect(redirect.getByRole("definition").first()).toHaveText("307");
    await expect(redirect.getByText("http://127.0.0.1:3000/feed")).toBeVisible();
    await expect(redirect.getByText("(empty body)")).toBeVisible();
  });
});
