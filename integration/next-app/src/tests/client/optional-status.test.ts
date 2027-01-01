import type { InferRpcResponseType } from "rpc4next/client";
import { createRpcTestClient } from "rpc4next/client/test";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { PathStructure } from "../../generated/rpc";
import { testRoutes } from "../../generated/rpc-test-manifest";

describe("optional response status through generated RPC types", () => {
  const client = createRpcTestClient<PathStructure>(testRoutes, {
    baseUrl: "http://localhost:3000",
  });
  const endpoint = client.api["optional-status"];

  it.each([false, true])("preserves the default 200 (teapot: %s)", async (teapot) => {
    const response = await endpoint.$get(undefined, {
      init: { headers: teapot ? { "x-teapot": "true" } : {} },
    });

    expectTypeOf(response.status).toEqualTypeOf<200 | 418 | 500>();
    expectTypeOf(response.ok).toEqualTypeOf<boolean>();
    expectTypeOf<InferRpcResponseType<typeof endpoint.$get, 200>>().toEqualTypeOf<{
      ok: boolean;
    }>();
    expect(response.status).toBe(teapot ? 418 : 200);
    expect(response.ok).toBe(!teapot);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});
