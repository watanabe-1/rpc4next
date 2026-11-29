import { expect, test } from "@playwright/test";

for (const teapot of [false, true]) {
  test(`optional response status uses its runtime default (teapot: ${teapot})`, async ({
    request,
  }) => {
    const response = await request.get("/api/optional-status", {
      headers: teapot ? { "x-teapot": "true" } : {},
    });

    expect(response.status()).toBe(teapot ? 418 : 200);
    expect(response.ok()).toBe(!teapot);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
}
