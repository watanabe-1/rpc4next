import { NextRequest } from "next/server";
import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import type { InferRpcResponseType } from "../client/inference";
import { createRpcClient } from "../client/rpc-client";
import type { RpcEndpoint, RpcGeneratedPathStructure } from "../client/types";
import { createRouteProcedure } from "./procedure";
import type { ProcedureRouteContract } from "./procedure-types";
import { createResponseHelpers } from "./route-context";
import type { TypedResponseInit } from "./types";

const helpers = createResponseHelpers();
const encoded = JSON.stringify({ ok: true });
const contract = {
  pathname: "/api/body",
  params: {},
} as ProcedureRouteContract<"/api/body", Record<never, never>>;

describe("pre-encoded response bodies", () => {
  it("keeps parsed JSON unknown for every status overload and header form", async () => {
    const optionalStatus: 201 | undefined = undefined as 201 | undefined;
    const init: TypedResponseInit<201, "application/json"> = {
      status: optionalStatus,
      headers: { "Content-Type": "application/json" },
    };
    const responses = [
      helpers.body(encoded, { status: 201, headers: { "Content-Type": "application/json" } }),
      helpers.body(encoded, { headers: { "Content-Type": "application/json" } }),
      helpers.body(encoded, init),
      helpers.body(encoded, { headersInit: new Headers({ "content-type": "application/json" }) }),
      helpers.body(encoded, { headers: { "content-type": "application/json" } }),
      helpers.body(encoded),
      helpers.body(encoded, 201),
    ];
    for (const response of responses) {
      expectTypeOf<Awaited<ReturnType<typeof response.json>>>().toBeUnknown();
      expectTypeOf<InferRpcResponseType<typeof response>>().toBeUnknown();
      await expect(response.json()).resolves.toEqual({ ok: true });
    }
    expectTypeOf<(typeof responses)[number]["status"]>().toEqualTypeOf<200 | 201>();
  });

  it.each(["application/json", "application/problem+json"] as const)(
    "keeps %s unknown through client inference",
    async (contentType) => {
      const GET = () =>
        helpers.body(encoded, {
          status: 202,
          headers: { "Content-Type": contentType },
        });
      const client = createRpcClient<
        RpcGeneratedPathStructure<{ api: RpcEndpoint & { $get: typeof GET } }>
      >("http://localhost", { fetch: async () => GET() });
      const response = await client.api.$get();
      expectTypeOf(response.status).toEqualTypeOf<202>();
      expectTypeOf(response.ok).toEqualTypeOf<true>();
      expectTypeOf<InferRpcResponseType<typeof client.api.$get>>().toBeUnknown();
      const value = await response.json();
      expectTypeOf(value).toBeUnknown();
      expect(value).toEqual({ ok: true });
    },
  );

  it("keeps output-validated wire strings distinct from parsed JSON", async () => {
    const { GET } = createRouteProcedure({
      onError: (_error, { response }) => response.error("INTERNAL_SERVER_ERROR"),
    })
      .forRoute(contract)
      .output(z.string().transform(() => encoded))
      .handle(({ response }) =>
        response.body("draft", {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .get({});
    const client = createRpcClient<
      RpcGeneratedPathStructure<{ api: RpcEndpoint & { $get: typeof GET } }>
    >("http://localhost", {
      fetch: async () =>
        GET(new NextRequest("http://localhost/api/body"), { params: Promise.resolve({}) }),
    });
    expectTypeOf<InferRpcResponseType<typeof client.api.$get, 201>>().toBeUnknown();
    const result = await client.api.$get();
    if (result.status === 201) {
      expectTypeOf<Awaited<ReturnType<typeof result.json>>>().toBeUnknown();
    }
    expect(result.status).toBe(201);
    await expect(result.json()).resolves.toEqual({ ok: true });
  });

  it("preserves text, binary, and structured JSON inference", async () => {
    const text = helpers.body("hello", { headers: { "Content-Type": "text/plain" } });
    const csv = helpers.body("id,name", { headers: { "Content-Type": "text/csv" } });
    const binary = helpers.body(new Uint8Array([1, 2]), {
      headers: { "Content-Type": "application/octet-stream" },
    });
    const json = helpers.json({ ok: true });
    expectTypeOf<Awaited<ReturnType<typeof text.text>>>().toEqualTypeOf<"hello">();
    expectTypeOf<InferRpcResponseType<typeof text>>().toEqualTypeOf<"hello">();
    expectTypeOf<InferRpcResponseType<typeof csv>>().toEqualTypeOf<"id,name">();
    expectTypeOf<InferRpcResponseType<typeof binary>>().toEqualTypeOf<Blob>();
    expectTypeOf<InferRpcResponseType<typeof json>>().toEqualTypeOf<{ ok: true }>();
    await expect(text.text()).resolves.toBe("hello");
    await expect(csv.text()).resolves.toBe("id,name");
    expect(new Uint8Array(await binary.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
    await expect(json.json()).resolves.toEqual({ ok: true });
  });
});
