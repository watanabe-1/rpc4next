import { procedure } from "rpc4next/server";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { routeContract } from "../app/patterns/page-helpers/route-contract";

describe("page terminal inference through the public API", () => {
  it.each([false, true])("renders cached and handled data safely (cached: %s)", async (cached) => {
    const handler = vi.fn<() => { body: { name: string } }>(() => ({ body: { name: "fresh" } }));
    const page = procedure
      .forRoute(routeContract)
      .use(() => ({ ctx: { requestId: "request" } }))
      .use(() => (cached ? { body: { cached: true as const } } : undefined))
      .use(() => ({ ctx: { name: "fresh" } }))
      .handle(handler)
      .page(({ data, ctx }) => {
        expectTypeOf(data).toEqualTypeOf<{ cached: true } | { name: string }>();
        expectTypeOf(ctx.requestId).toBeString();
        const unsafe = () => {
          // @ts-expect-error cached data has no name
          data.name.toUpperCase();
          // @ts-expect-error context added after the cache check may be absent
          ctx.name.toUpperCase();
        };
        void unsafe;

        return "name" in data ? data.name.toUpperCase() : "cached";
      });

    await expect(page({ params: Promise.resolve({}) })).resolves.toBe(cached ? "cached" : "FRESH");
    expect(handler).toHaveBeenCalledTimes(cached ? 0 : 1);
  });
});
