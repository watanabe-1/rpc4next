import { expect, test } from "@playwright/test";
import { createRpcClient } from "rpc4next/client";

import type { PathStructure } from "../src/generated/rpc";

test.describe("App Router URL resolution", () => {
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
});
