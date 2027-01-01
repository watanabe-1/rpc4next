import { expect, test } from "@playwright/test";
import { createRpcClient } from "rpc4next/client";

import type { PathStructure } from "../src/generated/rpc";

test("basePath applies to RPC requests and Next.js navigation", async ({ page }) => {
  const client = createRpcClient<PathStructure>("http://127.0.0.1:3101/docs");
  const url = client.api.users._userId("demo-user").$url({ query: { includePosts: "true" } });
  expect(url.path).toBe("http://127.0.0.1:3101/docs/api/users/demo-user?includePosts=true");
  expect(url.relativePath).toBe("/api/users/demo-user?includePosts=true");
  expect(url.pathname).toBe("/api/users/[userId]");
  const response = await client.api.users._userId("demo-user").$get({
    url: { query: { includePosts: "true" } },
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ userId: "demo-user", includePosts: true });

  await page.goto("/docs");
  await expect(
    page.getByText("/docs/api/users/demo-user?includePosts=true", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("/docs/api/posts", { exact: true })).toBeVisible();
  const link = page.getByRole("link", { name: "Open generated user" });
  await expect(link).toHaveAttribute("href", "/docs/users/demo-user");
  await link.click();
  await expect(page).toHaveURL(/\/docs\/users\/demo-user$/);
  await expect(page.getByText("grouped-user:demo-user")).toBeVisible();
});

test("browser RPC requests include basePath for GET and POST", async ({ page }) => {
  await page.goto("/docs/e2e-client");

  const [usersResponse] = await Promise.all([
    page.waitForResponse("**/api/users/browser-user?includePosts=true"),
    page.getByRole("button", { name: "call users", exact: true }).click(),
  ]);
  expect(usersResponse.url()).toBe(
    "http://127.0.0.1:3101/docs/api/users/browser-user?includePosts=true",
  );
  expect(usersResponse.request().method()).toBe("GET");
  expect(usersResponse.status()).toBe(200);
  await expect(page.getByTestId("users-result")).toHaveText(
    JSON.stringify({
      ok: true,
      status: 200,
      body: { ok: true, userId: "browser-user", includePosts: true },
    }),
  );

  const [postsResponse] = await Promise.all([
    page.waitForResponse("**/api/posts"),
    page.getByRole("button", { name: "call posts", exact: true }).click(),
  ]);
  expect(postsResponse.url()).toBe("http://127.0.0.1:3101/docs/api/posts");
  expect(postsResponse.request().method()).toBe("POST");
  expect(postsResponse.status()).toBe(201);
  await expect(page.getByTestId("posts-result")).toHaveText(
    JSON.stringify({
      ok: true,
      status: 201,
      body: { ok: true, title: "browser-title" },
    }),
  );
});

test("rewrites serve aliases without changing generated URLs", async ({ request }) => {
  const client = createRpcClient<PathStructure>("http://127.0.0.1:3101/docs");
  expect(client.api.users._userId("demo-user").$url().path).toBe(
    "http://127.0.0.1:3101/docs/api/users/demo-user",
  );
  const response = await request.get("/docs/public-user/demo-user");
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ userId: "demo-user" });
});
