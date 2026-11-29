import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createNextRoute } from "../server/next-route";
import { defaultProcedureOnError } from "../server/on-error";
import { procedure } from "../server/procedure";
import type { ProcedureRouteContract } from "../server/procedure-types";
import type { RpcEndpoint, RpcGeneratedPathStructure } from "./generated";
import { createRpcTestClient, type RpcTestRoute } from "./test";

const route = createNextRoute(
  procedure
    .forRoute({ pathname: "/transport", params: {} } as ProcedureRouteContract<
      "/transport",
      Record<never, never>
    >)
    .headers(
      z.object({
        "x-mode": z.enum(["safe", "fast"]).default("safe"),
        "x-optional": z.string().optional(),
      }),
    )
    .cookies(
      z.object({
        theme: z.enum(["light", "dark"]).default("light"),
        optional: z.string().optional(),
      }),
    )
    .handle(({ headers, cookies, response }) => response.json({ headers, cookies })),
  { method: "GET", onError: defaultProcedureOnError },
);

type Paths = RpcGeneratedPathStructure<{ transport: RpcEndpoint & { $get: typeof route.GET } }>;
const routes: RpcTestRoute[] = [
  {
    pathname: "/transport",
    methods: ["GET"],
    load: async () => ({
      GET: (request) => route.GET(request, { params: Promise.resolve({}) }),
    }),
  },
];

describe("typed request header and cookie absence", () => {
  it("preserves defaults and optional absence for explicit undefined inputs", async () => {
    const client = createRpcTestClient<Paths>(routes, { cookieMode: "explicit" });
    const omitted = await client.transport.$get({ requestHeaders: { headers: {}, cookies: {} } });
    const explicitUndefined = await client.transport.$get({
      requestHeaders: {
        headers: { "x-mode": undefined, "x-optional": undefined },
        cookies: { theme: undefined, optional: undefined },
      },
    });

    expect(omitted.status).toBe(200);
    expect(explicitUndefined.status).toBe(200);
    expect(await explicitUndefined.json()).toEqual(await omitted.json());

    const concrete = await client.transport.$get({
      requestHeaders: {
        headers: { "x-mode": "fast", "x-optional": "undefined" },
        cookies: { theme: "dark", optional: "" },
      },
    });
    expect(concrete.status).toBe(200);
    await expect(concrete.json()).resolves.toEqual({
      headers: { "x-mode": "fast", "x-optional": "undefined" },
      cookies: { theme: "dark", optional: "" },
    });
  });

  it("preserves header defaults and optional absence in managed mode", async () => {
    const client = createRpcTestClient<Paths>(routes);
    const result = await client.transport.$get({
      requestHeaders: { headers: { "x-mode": undefined, "x-optional": undefined } },
    });

    expect(result.status).toBe(200);
    await expect(result.json()).resolves.toEqual({
      headers: { "x-mode": "safe" },
      cookies: { theme: "light" },
    });
  });
});
