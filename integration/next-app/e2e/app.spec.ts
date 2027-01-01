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
    await expect(page.getByText("PlanRequiredBody, 402")).toBeVisible();
    await expect(page.getByText('"code": "UNAUTHORIZED"')).toBeVisible();
  });
});
