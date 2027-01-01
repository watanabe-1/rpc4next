import { expect, test } from "@playwright/test";
import { createRpcClient } from "rpc4next/client";
import { createRpcTestClient, type RpcTestRouteModule } from "rpc4next/client/test";

import type { PathStructure } from "../src/generated/rpc";

for (const { itemId, filter } of [
  { itemId: "日本語 + #?", filter: "a+b & c=d" },
  { itemId: "a/b", filter: "" },
  { itemId: "a%2Fb", filter: undefined },
]) {
  test(`in-process and Next.js agree on native params and query for ${itemId}`, async ({
    baseURL,
  }) => {
    const live = createRpcClient<PathStructure>(baseURL!);
    const local = createRpcTestClient<PathStructure>([
      {
        pathname: "/api/next-native/[itemId]",
        methods: ["GET"],
        load: () =>
          import("../app/api/next-native/[itemId]/route") as unknown as Promise<RpcTestRouteModule>,
      },
    ]);
    const args = { url: { query: { filter } } };
    const actual = await local.api["next-native"]._itemId(itemId).$get(args);
    const expected = await live.api["next-native"]._itemId(itemId).$get(args);
    expect(expected.status).toBe(200);
    expect(actual.status).toBe(expected.status);
    expect(actual.headers.get("content-type")).toBe(expected.headers.get("content-type"));
    const body = await expected.json();
    expect(body).toEqual({ ok: true, itemId, filter: filter ?? "all" });
    expect(await actual.json()).toEqual(body);
  });
}
