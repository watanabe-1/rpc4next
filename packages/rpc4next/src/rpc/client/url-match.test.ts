import { describe, expect, expectTypeOf, it } from "vitest";

import type { ParamsKey, RpcEndpoint, RpcGeneratedPathStructure } from "./generated";
import { createRpcClient } from "./index";

type PathStructure = RpcGeneratedPathStructure<{
  日本語: {
    users: { __id: RpcEndpoint & Record<ParamsKey, { _id: string }> };
    files: { ____slug: RpcEndpoint & Record<ParamsKey, { _slug: string[] }> };
    optional: {
      ______slug: RpcEndpoint & Record<ParamsKey, { _slug: string[] | undefined }>;
    };
    "%5Fescaped": RpcEndpoint;
  };
}>;

const rpc = createRpcClient<PathStructure>("https://example.com");
describe("public URL generation", () => {
  it.each([
    ["a/", "a%2F"],
    ["/a", "%2Fa"],
    ["/", "%2F"],
    ["/a/", "%2Fa%2F"],
    ["a/b", "a%2Fb"],
    ["a%2F", "a%2F"],
  ] as const)("builds static key %s at different depths", async (key, encoded) => {
    type StaticRoutes = Record<typeof key, RpcEndpoint & { child: RpcEndpoint }>;
    type Routes = RpcGeneratedPathStructure<StaticRoutes & { nested: StaticRoutes }>;
    const client = createRpcClient<Routes>("https://example.com");

    for (const [route, expected] of [
      [client[key], `/${encoded}`],
      [client.nested[key], `/nested/${encoded}`],
      [client[key].child, `/${encoded}/child`],
    ] as const) {
      const url = route.$url({ hash: "section" });
      expect(url.relativePath).toBe(`${expected}#section`);
    }
  });

  it("builds a dynamic parameter with a leading underscore", async () => {
    const url = rpc.日本語.users.__id("a/b 日本語").$url({ hash: "見出し" });

    expect(url.params).toEqual({ _id: "a/b 日本語" });
    expectTypeOf(url.params).toEqualTypeOf<{ _id: string }>();
  });

  it("builds a catch-all parameter with a leading underscore", async () => {
    const url = rpc.日本語.files.____slug(["a/b", "日本語", "%2F"]).$url();

    expect(url.params).toEqual({ _slug: ["a/b", "日本語", "%2F"] });
    expectTypeOf(url.params).toEqualTypeOf<{ _slug: string[] }>();
  });

  it.each([{ value: ["a/b", "日本語"] }, { value: undefined }])(
    "builds an optional catch-all parameter ($value)",
    async ({ value }) => {
      const url = rpc.日本語.optional.______slug(value).$url();

      expect(url.params).toEqual({ _slug: value });
      expectTypeOf(url.params).toEqualTypeOf<{ _slug: string[] | undefined }>();
    },
  );

  it("builds Japanese and escaped static segments", async () => {
    const url = rpc.日本語["%5Fescaped"].$url();

    expect(url.relativePath).toBe("/%E6%97%A5%E6%9C%AC%E8%AA%9E/_escaped");
    expect(url.pathname).toBe("/日本語/_escaped");
  });
});
