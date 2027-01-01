import { expect, test } from "@playwright/test";

test.describe("Page inputs and navigation", () => {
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

  test("the page renders normally without a mode", async ({ page }) => {
    await page.goto("/patterns/page-helpers");
    await expect(page.getByText("page-helper:render")).toBeVisible();
  });

  test("page.redirect sends the viewer to the feed", async ({ page }) => {
    await page.goto("/patterns/page-helpers?mode=redirect");
    await expect(page).toHaveURL("/feed");
    await expect(page.getByText("feed-page")).toBeVisible();
  });

  test("the shared page error handler renders a fallback", async ({ page }) => {
    await page.goto("/patterns/page-helpers?mode=error");
    await expect(page.getByText("page-helper-error")).toBeVisible();
  });

  test("page.notFound returns HTTP 404", async ({ page }) => {
    const notFoundResponse = await page.goto("/patterns/page-helpers?mode=not-found");
    expect(notFoundResponse?.status()).toBe(404);
  });
});
