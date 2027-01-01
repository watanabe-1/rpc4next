import { describe, expect, expectTypeOf, it } from "vitest";

import type {
  PageRouteMarker,
  ParamsKey,
  RpcEndpoint,
  RpcGeneratedPathStructure,
} from "./generated";
import {
  createRpcTestClient,
  createRpcTestPageClient,
  createRpcTestPageFileClient,
  type RpcTestPage,
  type RpcTestPageHandler,
} from "./test";

const loadTestPage = (page: RpcTestPageHandler) => async () => ({ default: page });

const pageWithQuery = async (_props: {
  searchParams?: Promise<{ q?: string; tag?: string | string[] }>;
}) => undefined;
const pageWithResult = async () => ({ route: "typed" as const });

type TestPathStructure = RpcGeneratedPathStructure<{
  feed: RpcEndpoint;
  missing: RpcEndpoint;
  search: PageRouteMarker<typeof pageWithQuery> & RpcEndpoint;
  typed: PageRouteMarker<typeof pageWithResult> & RpcEndpoint;
  photo: {
    _id: RpcEndpoint & Record<ParamsKey, { id: string }>;
  };
  docs: {
    ___parts: RpcEndpoint & Record<ParamsKey, { parts: string[] }>;
    optional: {
      _____parts: RpcEndpoint & Record<ParamsKey, { parts: string[] | undefined }>;
    };
  };
}>;

describe.each(["route", "page"] as const)("%s test client route params", (clientKind) => {
  const pathnames = ["/photo/[id]", "/docs/[...parts]", "/docs/optional/[[...parts]]"];
  const client =
    clientKind === "route"
      ? createRpcTestClient<TestPathStructure>(
          pathnames.map((pathname) => ({
            pathname,
            methods: ["GET"],
            load: async () => ({
              GET: async (_request, { params }) => Response.json(await params),
            }),
          })),
        )
      : createRpcTestPageClient<TestPathStructure>(
          pathnames.map((pathname) => ({
            pathname,
            load: loadTestPage(async ({ params }) => params),
          })),
        );

  const call = async (endpoint: unknown) => {
    if (clientKind === "page") {
      return (endpoint as { $render: () => Promise<unknown> }).$render();
    }

    const response = await (endpoint as { $get: () => Promise<Response> }).$get();
    expect(response.status).toBe(200);

    return response.json();
  };

  it.each(["a", "a/b"])("keeps dynamic params as strings: %s", async (id) => {
    expect(await call(client.photo._id(id))).toEqual({ id });
  });

  it.each<{ parts: [string, ...string[]] }>([
    { parts: ["a"] },
    { parts: ["a", "b"] },
    { parts: ["a/b"] },
    { parts: ["a/b", "c%2Fd"] },
  ])("keeps catch-all params as arrays: $parts", async ({ parts }) => {
    expect(await call(client.docs.___parts(parts))).toEqual({ parts });
  });

  it.each<{ parts?: string[] }>([
    {},
    { parts: ["a"] },
    { parts: ["a", "b"] },
    { parts: ["a/b"] },
    { parts: ["a/b", "c%2Fd"] },
  ])("infers optional catch-all params: $parts", async ({ parts }) => {
    const result = await call(client.docs.optional._____parts(parts));
    // JSON omits undefined properties in route responses.
    expect(result).toEqual(clientKind === "route" && parts === undefined ? {} : { parts });
  });
});

describe.each(["route", "page"] as const)("%s test client static encoding", (clientKind) => {
  type EncodingPathStructure = RpcGeneratedPathStructure<
    Record<string, RpcEndpoint & { _id: RpcEndpoint; ___parts: RpcEndpoint; b: RpcEndpoint }>
  >;

  const createClient = (pathnames: string[]) =>
    clientKind === "route"
      ? createRpcTestClient<EncodingPathStructure>(
          pathnames.map((pathname) => ({
            pathname,
            methods: ["GET"],
            load: async () => ({
              GET: async (_request, { params }) =>
                Response.json({ pathname, params: await params }),
            }),
          })),
        )
      : createRpcTestPageClient<EncodingPathStructure>(
          pathnames.map((pathname) => ({
            pathname,
            load: loadTestPage(async ({ params }) => ({ pathname, params: await params })),
          })),
        );

  const call = async (endpoint: unknown) => {
    if (clientKind === "page") {
      return (endpoint as { $render: () => Promise<unknown> }).$render();
    }

    const response = await (endpoint as { $get: () => Promise<Response> }).$get();
    expect(response.status).toBe(200);

    return response.json();
  };

  it.each([
    ["日本語", "日本語"],
    ["日本語", "%e6%97%a5%e6%9c%ac%e8%aa%9e"],
    ["%E6%97%A5%E6%9C%AC%E8%AA%9E", "日本語"],
    ["hello world", "hello world"],
    ["hello%20world", "hello world"],
    ["a%2fb", "a%2Fb"],
    ["%E3%81%ZZ", "%E3%81%ZZ"],
    ["%E0%A4%A", "%E0%A4%A"],
    ["100%", "100%25"],
    ["a.b+(c)$^!", "a.b+(c)$^!"],
  ])("matches manifest segment %s against client key %s", async (segment, key) => {
    const pathname = `/${segment}`;
    const client = createClient([pathname]);
    expect(await call(client[key])).toEqual({ pathname, params: {} });
  });

  it("keeps encoded slashes distinct from path separators", async () => {
    const client = createClient(["/a/b", "/a%2Fb"]);
    expect(await call(client["a%2Fb"])).toEqual({ pathname: "/a%2Fb", params: {} });
    expect(await call(client.a.b)).toEqual({ pathname: "/a/b", params: {} });
  });

  it("falls back to a shorter prefix when the deeper pattern does not match", async () => {
    const client = createClient(["/a/b/[id]/edit", "/a/[...parts]", "/[...rest]"]);
    expect(await call(client.a.b)).toEqual({
      pathname: "/a/[...parts]",
      params: { parts: ["b"] },
    });
    expect(await call(client.elsewhere)).toEqual({
      pathname: "/[...rest]",
      params: { rest: ["elsewhere"] },
    });
  });

  it("keeps optional catch-all priority at a matching static prefix", async () => {
    const client = createClient(["/a", "/a/[[...parts]]", "/[slug]"]);
    expect(await call(client.a)).toEqual({
      pathname: "/a/[[...parts]]",
      params: clientKind === "page" ? { parts: undefined } : {},
    });
  });

  it("normalizes static suffixes and keeps matching dynamic fallbacks", async () => {
    const client = createClient(["/[group]/other", "/[group]/%62", "/[...parts]"]);
    expect(await call(client.a.b)).toEqual({
      pathname: "/[group]/%62",
      params: { group: "a" },
    });
    expect(await call(client.axb)).toEqual({
      pathname: "/[...parts]",
      params: { parts: ["axb"] },
    });
  });

  it.each(["日本語", "a b", "a/b", "%2F", "%E3%81%ZZ"])(
    "decodes dynamic values once under a static Japanese segment: %s",
    async (id) => {
      const client = createClient(["/日本語/[id]"]);
      expect(await call(client["日本語"]._id(id))).toEqual({
        pathname: "/日本語/[id]",
        params: { id },
      });
    },
  );

  it("preserves malformed dynamic encodings as raw values", async () => {
    const client = createClient(["/[id]"]);
    expect(await call(client["%E3%81%ZZ"])).toEqual({
      pathname: "/[id]",
      params: { id: "%E3%81%ZZ" },
    });
  });

  it("decodes catch-all values within each segment under a static Japanese segment", async () => {
    const client = createClient(["/日本語/[...parts]"]);
    const parts: [string, ...string[]] = ["a/b", "%2F", "日本語", "%E3%81%ZZ"];
    expect(await call(client["日本語"].___parts(parts))).toEqual({
      pathname: "/日本語/[...parts]",
      params: { parts },
    });
  });

  it("prioritizes normalized static segments over dynamic routes", async () => {
    const client = createClient(["/[id]", "/日本語"]);
    expect(await call(client["日本語"])).toEqual({ pathname: "/日本語", params: {} });
  });

  it("escapes regex metacharacters in static segments", async () => {
    const client = createClient(["/a.b", "/[id]"]);
    expect(await call(client["a.b"])).toEqual({ pathname: "/a.b", params: {} });
    expect(await call(client.axb)).toEqual({ pathname: "/[id]", params: { id: "axb" } });
  });
});

describe("in-process HEAD responses", () => {
  type Endpoint = RpcEndpoint & { $head: () => Response };
  type Paths = RpcGeneratedPathStructure<{ feed: Endpoint; missing: Endpoint; other: Endpoint }>;

  it("discards the stream but preserves status and headers for explicit HEAD", async () => {
    let cancelled = false;
    const client = createRpcTestClient<Paths>([
      {
        pathname: "/feed",
        methods: ["HEAD"],
        load: async () => ({
          HEAD: () =>
            new Response(
              new ReadableStream({
                cancel() {
                  cancelled = true;
                },
              }),
              {
                status: 202,
                statusText: "Queued",
                headers: { "content-length": "7" },
              },
            ),
        }),
      },
    ]);
    const response = await client.feed.$head();
    expect(response.body).toBeNull();
    expect(response.status).toBe(202);
    expect(response.statusText).toBe("Queued");
    expect(response.headers.get("content-length")).toBe("7");
    expect(cancelled).toBe(true);
  });

  it("returns bodyless routing errors and preserves Allow", async () => {
    const client = createRpcTestClient<Paths>([
      {
        pathname: "/other",
        methods: ["POST"],
        load: async () => ({ POST: () => new Response() }),
      },
    ]);
    const missing = await client.missing.$head();
    expect(missing.status).toBe(404);
    expect(missing.body).toBeNull();
    const other = await client.other.$head();
    expect(other.status).toBe(405);
    expect(other.headers.get("allow")).toBe("POST");
    expect(other.body).toBeNull();
  });
});

describe("createRpcTestClient route priority", () => {
  type Paths = RpcGeneratedPathStructure<{
    photo: { _id: RpcEndpoint & { $get: () => Response } };
  }>;

  it("keeps the first equal match and returns 405 without falling back to another handler", async () => {
    const client = createRpcTestClient<Paths>([
      {
        pathname: "/photo/[slug]",
        methods: ["POST"],
        load: async () => ({ POST: () => new Response() }),
      },
      {
        pathname: "/photo/[id]",
        methods: ["GET"],
        load: async () => ({ GET: () => new Response() }),
      },
      {
        pathname: "/[...rest]",
        methods: ["GET"],
        load: async () => ({ GET: () => new Response() }),
      },
    ]);

    const response = await client.photo._id("42").$get();
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });

  it("matches app-relative routes while preserving the public request URL", async () => {
    const baseUrl = "https://example.test/app/";
    const client = createRpcTestClient<Paths>(
      [
        {
          pathname: "/photo/[id]",
          methods: ["GET"],
          load: async () => ({
            GET: async (request, { params }) => Response.json([request.url, await params]),
          }),
        },
        {
          pathname: "/app/photo/[id]",
          methods: ["GET"],
          load: async () => {
            throw new Error("wrong route");
          },
        },
      ],
      { baseUrl },
    );
    const response = await client.photo._id("42").$get();
    expect(await response.json()).toEqual(["https://example.test/app/photo/42", { id: "42" }]);
  });
});
describe("createRpcTestPageClient", () => {
  it.each(["", "/", "/app/", "https://example.test/app"])(
    "resolves relative page URLs with base %j in both test clients",
    async (baseUrl) => {
      const pages = [
        {
          file: "other",
          pathname: "/app/photo/[id]",
          load: loadTestPage(async () => "wrong page"),
        },
        {
          file: "photo",
          pathname: "/photo/[id]",
          load: loadTestPage(async ({ params }) => params),
        },
      ] as const;
      const client = createRpcTestPageClient<TestPathStructure>(pages, { baseUrl });
      const files = createRpcTestPageFileClient(pages, { baseUrl });

      await expect(client.photo._id(42).$render()).resolves.toEqual({ id: "42" });
      await expect(files.page("photo").$render({ params: { id: 42 } })).resolves.toEqual({
        id: "42",
      });
    },
  );

  it("ignores inherited values for omitted optional page parameters", async () => {
    const files = createRpcTestPageFileClient([
      {
        file: "docs",
        pathname: "/docs/[id]/[[...parts]]",
        load: loadTestPage(async ({ params }) => params),
      },
    ]);
    const params: { id: string; parts?: string[] } = Object.create({ parts: ["inherited"] });
    params.id = "one";

    const render = files.page("docs").$render;
    const _checkParams = () => {
      // @ts-expect-error The optional catch-all does not make the parent id optional.
      void render({ params: { parts: ["first"] } });
      // @ts-expect-error Catch-all inputs must be arrays, even for a single segment.
      void render({ params: { id: "one", parts: "first" } });
    };
    await expect(render({ params })).resolves.toEqual({
      id: "one",
      parts: undefined,
    });
  });

  it("reports equal priorities after normalizing a shared static prefix", async () => {
    const client = createRpcTestPageClient<TestPathStructure>([
      { pathname: "/%70hoto/[slug]", load: loadTestPage(() => "slug") },
      { pathname: "/photo/[id]", load: loadTestPage(() => "id") },
    ]);

    await expect(client.photo._id("42").$render()).rejects.toThrow(
      'Multiple rpc4next test pages matched "/photo/42"',
    );
  });

  it("checks ambiguity only among the highest priority matching pages", async () => {
    const client = createRpcTestPageClient<TestPathStructure>([
      { pathname: "/[slug]", load: loadTestPage(() => "slug") },
      { pathname: "/feed", load: loadTestPage(() => "feed") },
      { pathname: "/[id]", load: loadTestPage(() => "id") },
    ]);

    await expect(client.feed.$render()).resolves.toBe("feed");
    await expect(client.missing.$render()).rejects.toThrow(
      'Multiple rpc4next test pages matched "/missing"',
    );
  });

  it("keeps static segments distinct from identical dynamic keys in file tests", async () => {
    const client = createRpcTestPageFileClient([
      {
        file: "page",
        pathname: "/_id/[id]/___parts/[...parts]/_id",
        load: loadTestPage(async ({ params }) => params),
      },
    ] as const);

    await expect(
      client.page("page").$render({ params: { id: "abc", parts: ["a/b", "c"] } }),
    ).resolves.toEqual({ id: "abc", parts: ["a/b", "c"] });
  });

  it("requires a file when multiple pages share a pathname", async () => {
    const pageClient = createRpcTestPageClient<TestPathStructure>([
      { file: "./@team/page", pathname: "/feed", load: loadTestPage(() => "team") },
      { file: "./@analytics/page", pathname: "/feed", load: loadTestPage(() => "analytics") },
    ]);

    await expect(pageClient.feed.$render()).rejects.toThrow(
      'Multiple rpc4next test pages matched "/feed"',
    );
  });

  it("selects individual files and preserves their input and result types", async () => {
    const team = async ({ searchParams }: { searchParams: Promise<{ team: string }> }) => ({
      team: (await searchParams).team,
    });
    const analytics = async ({ searchParams }: { searchParams: Promise<{ period: string }> }) => ({
      period: (await searchParams).period,
    });
    const client = createRpcTestPageFileClient([
      { file: "team", pathname: "/[id]", load: async () => ({ default: team }) },
      { file: "analytics", pathname: "/[id]", load: async () => ({ default: analytics }) },
    ] as const);
    const renderTeam = client.page("team").$render;
    expectTypeOf(renderTeam({ params: { id: "a" }, query: { team: "x" } })).toEqualTypeOf<
      Promise<{ team: string }>
    >();
    const _checkPageTypes = () => {
      // @ts-expect-error The selected page has its own query contract.
      void renderTeam({ params: { id: "a" }, query: { period: "month" } });
      // @ts-expect-error Dynamic parameters are required.
      void renderTeam({ query: { team: "x" } });
      // @ts-expect-error Page identifiers come from the manifest.
      client.page("missing");
    };

    await expect(renderTeam({ params: { id: "a" }, query: { team: "x" } })).resolves.toEqual({
      team: "x",
    });
    await expect(
      client.page("analytics").$render({ params: { id: "a" }, query: { period: "month" } }),
    ).resolves.toEqual({ period: "month" });
  });

  it("renders a matching static page", async () => {
    const pageClient = createRpcTestPageClient<TestPathStructure>([
      {
        pathname: "/feed",
        load: loadTestPage(async ({ params }) => ({
          route: "feed",
          params: await params,
        })),
      },
    ]);

    await expect(pageClient.feed.$render()).resolves.toEqual({
      route: "feed",
      params: {},
    });
  });

  it("infers dynamic params from the pathname", async () => {
    const pageClient = createRpcTestPageClient<TestPathStructure>([
      {
        pathname: "/photo/[id]",
        load: loadTestPage(async ({ params }) => params),
      },
    ]);

    await expect(pageClient.photo._id("photo-1").$render()).resolves.toEqual({
      id: "photo-1",
    });
  });

  it("infers catch-all and optional catch-all params", async () => {
    const catchAllPage: RpcTestPage = {
      pathname: "/docs/[...parts]",
      load: loadTestPage(async ({ params }) => params),
    };
    const optionalCatchAllPage: RpcTestPage = {
      pathname: "/docs/optional/[[...parts]]",
      load: loadTestPage(async ({ params }) => params),
    };
    const pageClient = createRpcTestPageClient<TestPathStructure>([
      catchAllPage,
      optionalCatchAllPage,
    ]);

    await expect(pageClient.docs.___parts(["a", "b"]).$render()).resolves.toEqual({
      parts: ["a", "b"],
    });
    await expect(pageClient.docs.optional._____parts().$render()).resolves.toEqual({
      parts: undefined,
    });
    await expect(pageClient.docs.optional._____parts(["a", "b"]).$render()).resolves.toEqual({
      parts: ["a", "b"],
    });
  });

  it("converts query strings to the Next page searchParams shape", async () => {
    const pageClient = createRpcTestPageClient<TestPathStructure>([
      {
        pathname: "/search",
        load: loadTestPage(async ({ searchParams }) => searchParams),
      },
    ]);

    await expect(
      pageClient.search.$render({
        url: { query: { q: "rpc4next", tag: ["one", "two"] } },
      }),
    ).resolves.toEqual({
      q: "rpc4next",
      tag: ["one", "two"],
    });
  });

  it("throws a clear error when no page matches", async () => {
    const pageClient = createRpcTestPageClient<TestPathStructure>([
      {
        pathname: "/feed",
        load: loadTestPage(() => "feed"),
      },
    ]);

    await expect(pageClient.missing.$render()).rejects.toThrow(
      'No rpc4next test page matched "/missing".',
    );
  });

  it("infers the generated page return type for render results", () => {
    const pageClient = createRpcTestPageClient<TestPathStructure>([
      {
        pathname: "/typed",
        load: loadTestPage(pageWithResult),
      },
    ]);

    expectTypeOf(pageClient.typed.$render()).toEqualTypeOf<Promise<{ route: "typed" }>>();
  });
});
