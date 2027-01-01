import { NextRequest } from "next/server";
import { createRpcClient, type InferRpcResponseType } from "rpc4next/client";
import { describe, expect, expectTypeOf, it } from "vitest";

import { GET } from "../../../app/api/parameterized-response/route";
import type { PathStructure } from "../../generated/rpc";

describe("parameterized responses", () => {
  it("preserves parameterized JSON through the generated client", async () => {
    const client = createRpcClient<PathStructure>("http://localhost", {
      fetch: async () =>
        GET(new NextRequest("http://localhost/api/parameterized-response"), {
          params: Promise.resolve({}),
        }),
    });
    type Method = (typeof client.api)["parameterized-response"]["$get"];
    expectTypeOf<InferRpcResponseType<Method, 200>>().toBeUnknown();
    const response = await client.api["parameterized-response"].$get();
    if (response.status === 200) {
      expectTypeOf<Awaited<ReturnType<typeof response.json>>>().toBeUnknown();
    }
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(await response.json()).toEqual({ ok: true });
  });
});
