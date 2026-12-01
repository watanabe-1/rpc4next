import { expect, test } from "@playwright/test";

test("serves parameterized JSON from a route procedure", async ({ request }) => {
  const response = await request.get("/api/parameterized-response");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("application/json; charset=utf-8");
  expect(await response.json()).toEqual({ ok: true });
});
