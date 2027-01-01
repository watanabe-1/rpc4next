import { NextRequest } from "next/server";
import {
  CATCH_ALL_PREFIX,
  DYNAMIC_PREFIX,
  encodeRouteParamName,
  HTTP_METHODS,
  type HttpMethod,
  OPTIONAL_CATCH_ALL_PREFIX,
} from "rpc4next-shared";

import { searchParamsToObject } from "../lib/search-params";
import { runWithRpcPageTestRequest } from "../server/page-test-request-context";
import type { ProcedureRouteContract } from "../server/procedure-types";
import { makeCreateRpc } from "./rpc";
import { createRpcClient } from "./rpc-client";
import type {
  AllOptional,
  DynamicKey,
  DynamicPathProxyAsFunction,
  InferPageRenderResult,
  InferPageQuery,
  PathMarkerKey,
  PathParamArgs,
  PathParamsInput,
  RpcClientCreationOptions,
  RpcEndpoint,
  RpcGeneratedPathStructure,
  UrlArgsObj,
  UrlOptions,
} from "./types";
import { createUrl, safeDecodeSegment } from "./url";

export type { DynamicPathProxyAsFunction } from "./types";

/** Dynamic params supplied to route handlers by `createRpcTestClient`. */
export type RpcTestRouteParams = Record<string, string | string[] | undefined>;
/** Resolves test-only route params from the request when pathname inference is not enough. */
export type RpcTestRouteParamsResolver = (context: {
  request: NextRequest;
  url: URL;
}) => RpcTestRouteParams | Promise<RpcTestRouteParams>;

/** Next.js route handler shape loaded by the generated rpc4next test manifest. */
export type RpcTestRouteHandler = (
  request: NextRequest,
  segmentData: { params: Promise<RpcTestRouteParams> },
) => Response | Promise<Response>;

/** Module shape for a route file used by the generated rpc4next test manifest. */
export type RpcTestRouteModule = Partial<Record<HttpMethod, RpcTestRouteHandler>>;

/** Route manifest entry consumed by `createRpcTestClient`. */
export type RpcTestRoute = Pick<ProcedureRouteContract, "pathname"> & {
  load: () => Promise<RpcTestRouteModule>;
  methods: readonly HttpMethod[];
  params?: RpcTestRouteParams | RpcTestRouteParamsResolver;
};

/** Next.js page handler shape loaded by the generated rpc4next test manifest. */
export type RpcTestPageHandler = (props: {
  params: Promise<RpcTestRouteParams>;
  searchParams?: Promise<RpcTestRouteParams>;
}) => unknown | Promise<unknown>;

/** Module shape for a page file used by the generated rpc4next test manifest. */
export type RpcTestPageModule = {
  default: RpcTestPageHandler;
};

/** Page manifest entry consumed by `createRpcTestPageClient`. */
export type RpcTestPage = Pick<ProcedureRouteContract, "pathname"> & {
  /** Import path of the page relative to the generated test manifest. */
  file?: string;
  /** Type-only query override emitted for pages exporting Query. */
  queryType?: unknown;
  load: () => Promise<RpcTestPageModule>;
  params?: RpcTestRouteParams | RpcTestRouteParamsResolver;
};

/** Options for the in-process route test client. */
export type RpcTestClientOptions = Omit<RpcClientCreationOptions, "fetch"> & {
  baseUrl?: string;
};

/** Options for the in-process page render test client. */
export type RpcTestPageRendererOptions = {
  baseUrl?: string;
};

type RpcTestPageRenderOptions<T> = { init?: RequestInit } & UrlArgsObj<T, never>;
type RpcTestPageRenderArgs<T, TOptions = RpcTestPageRenderOptions<T>> =
  AllOptional<TOptions> extends true ? [options?: TOptions] : [options: TOptions];
type RpcTestPagePathProxyAsFunction<T> = {
  $render: (...args: RpcTestPageRenderArgs<T>) => Promise<InferPageRenderResult<T>>;
};
/** Generated page test proxy shape with `$render()` available at page leaves. */
export type RpcTestPageDynamicPathProxyAsFunction<T> = Omit<
  (T extends RpcEndpoint ? RpcTestPagePathProxyAsFunction<T> : unknown) & {
    [K in keyof T]: K extends DynamicKey
      ? (...args: PathParamArgs<K>) => RpcTestPageDynamicPathProxyAsFunction<T[K]>
      : RpcTestPageDynamicPathProxyAsFunction<T[K]>;
  },
  PathMarkerKey
>;

const DEFAULT_TEST_BASE_URL = "http://rpc4next.test";
const httpMethods = new Set<string>(HTTP_METHODS);

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeSegment = (value: string) => encodeURIComponent(safeDecodeSegment(value));

const routeParams = [
  {
    kind: "optional-catch-all",
    syntax: /^\[\[\.\.\.(.+)\]\]$/,
    prefix: OPTIONAL_CATCH_ALL_PREFIX,
    pattern: "(?:/(.*))?",
    priority: 1,
  },
  {
    kind: "catch-all",
    syntax: /^\[\.\.\.(.+)\]$/,
    prefix: CATCH_ALL_PREFIX,
    pattern: "/(.+)",
    priority: 2,
  },
  {
    kind: "dynamic",
    syntax: /^\[(.+)\]$/,
    prefix: DYNAMIC_PREFIX,
    pattern: "/([^/]+)",
    priority: 3,
  },
] as const;

const parseRouteParam = (segment: string) => {
  for (const param of routeParams) {
    const match = param.syntax.exec(segment);
    if (match) return { ...param, name: match[1] };
  }
};

const compareRoutePriority = (left: readonly number[], right: readonly number[]) => {
  for (let index = 0; index < Math.min(left.length, right.length); index++) {
    const difference = right[index] - left[index];
    if (difference) return difference;
  }

  return right.length - left.length;
};

const compileRoute = <T extends Pick<ProcedureRouteContract, "pathname">>(route: T) => {
  const params: NonNullable<ReturnType<typeof parseRouteParam>>[] = [];
  const priority: number[] = [];
  let prefix = "";
  let suffix = "";
  let pattern = "";
  for (const segment of route.pathname.split("/").filter(Boolean)) {
    const param = parseRouteParam(segment);
    priority.push(param?.priority ?? 4);
    if (param) {
      params.push(param);
      suffix = "";
      pattern += param.pattern;
    } else {
      const normalized = normalizeSegment(segment);
      if (!params.length) prefix += "/" + normalized;
      else suffix += "/" + normalized;
      pattern += "/" + escapeRegex(normalized);
    }
  }
  const matcher = new RegExp(`^${pattern || "/"}(?:/)?$`);
  const matchParams = (input: string): RpcTestRouteParams | null => {
    const match = matcher.exec(input);
    if (!match) return null;

    const result: RpcTestRouteParams = Object.create(null);
    for (let index = 0; index < params.length; index++) {
      const { name, kind } = params[index];
      const captured = match[index + 1];
      if (captured === undefined || captured === "") {
        if (kind === "optional-catch-all") {
          result[name] = undefined;
        }

        continue;
      }

      result[name] =
        kind === "dynamic"
          ? safeDecodeSegment(captured)
          : captured.split("/").map(safeDecodeSegment);
    }

    return result;
  };

  return { route, prefix, suffix, priority, matchParams };
};

const createRouteLookup = <T extends Pick<ProcedureRouteContract, "pathname">>(
  routes: readonly T[],
  kind: "route" | "page",
  baseUrl: string,
) => {
  const groups = new Map<string, ReturnType<typeof compileRoute<T>>[]>();
  let longestPrefix = 0;
  for (const route of routes) {
    const matcher = compileRoute(route);
    longestPrefix = Math.max(longestPrefix, matcher.prefix.length);
    const group = groups.get(matcher.prefix);
    if (group) group.push(matcher);
    else groups.set(matcher.prefix, [matcher]);
  }
  for (const group of groups.values()) {
    group.sort((a, b) => compareRoutePriority(a.priority, b.priority));
  }

  const prefixPath = getInputUrl(baseUrl).pathname.replace(/\/$/, "");

  return (publicPath: string) => {
    if (publicPath !== prefixPath && !publicPath.startsWith(`${prefixPath}/`)) return undefined;
    const pathname = publicPath.slice(prefixPath.length) || "/";
    // Normalize segments separately so encoded slashes remain inside their segment.
    const input = pathname.split("/").map(normalizeSegment).join("/");
    const end = input.endsWith("/") ? input.length - 1 : input.length;
    // A longer static prefix always wins. A mismatch after it can still fall
    // back to a dynamic segment or catch-all at an earlier boundary.
    // Skip arbitrarily long catch-all tails before looking up any prefixes.
    let prefix =
      input.length > longestPrefix ? input.slice(0, input.lastIndexOf("/", longestPrefix)) : input;
    while (true) {
      let best: { route: T; params: RpcTestRouteParams; priority: number[] } | undefined;
      for (const { route, suffix, priority, matchParams } of groups.get(prefix) ?? []) {
        if (best && compareRoutePriority(best.priority, priority) !== 0) break;
        // Routes such as /users/[id]/settings can share a large prefix group.
        if (suffix && !input.endsWith(suffix, end)) continue;
        const params = matchParams(input);
        if (!params) continue;
        if (best) {
          throw new Error(
            `Multiple rpc4next test pages matched "${pathname}". Use createRpcTestPageFileClient to select a page.`,
          );
        }
        best = { route, params, priority };
        if (kind === "route") break;
      }
      if (best || !prefix) return best;

      prefix = prefix.slice(0, prefix.lastIndexOf("/"));
    }
  };
};

// createUrl has already applied the client base. Resolve relative paths against the test origin.
const getInputUrl = (input: RequestInfo | URL) =>
  new URL(input instanceof Request ? input.url : input, DEFAULT_TEST_BASE_URL);

const createNextRequest = (input: Request | URL, init?: RequestInit) => {
  const nextInit: ConstructorParameters<typeof NextRequest>[1] = init
    ? {
        ...init,
        signal: init.signal ?? undefined,
      }
    : undefined;

  return new NextRequest(input, nextInit);
};

const getRequestMethod = (input: RequestInfo | URL, init?: RequestInit) => {
  return (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
};

const resolveRouteParams = async (
  route: Pick<RpcTestRoute, "params">,
  inferredParams: RpcTestRouteParams,
  request: NextRequest,
  url: URL,
): Promise<RpcTestRouteParams> => {
  if (typeof route.params === "function") {
    return route.params({ request, url });
  }

  if (
    route.params &&
    (Object.keys(route.params).length > 0 || Object.keys(inferredParams).length === 0)
  ) {
    return route.params;
  }

  return inferredParams;
};

/**
 * Creates an in-process RPC client for route-handler tests.
 *
 * The client keeps the same generated path and input types as `createRpcClient`, but dispatches
 * requests directly to loaded route modules instead of starting Next.js or mocking HTTP with a
 * separate server. Cookie handling defaults to managed mode, as with `createRpcClient`; use
 * `cookieMode: "explicit"` to supply cookie arguments in server-side tests.
 */
export const createRpcTestClient = (<T extends RpcGeneratedPathStructure>(
  routes: readonly RpcTestRoute[],
  options?: RpcTestClientOptions,
) => {
  const { baseUrl = DEFAULT_TEST_BASE_URL, ...clientOptions } = options ?? {};
  const lookup = createRouteLookup(routes, "route", baseUrl);
  const testFetch: typeof fetch = async (input, init) => {
    const url = getInputUrl(input);
    const method = getRequestMethod(input, init);
    if (!httpMethods.has(method)) {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const match = lookup(url.pathname);
    if (!match) return new Response(method === "HEAD" ? null : "Not Found", { status: 404 });

    const { route, params } = match;
    const routeModule = await route.load();
    const handler = routeModule[method as HttpMethod];
    if (!handler) {
      const allowedMethods = route.methods.filter((allowedMethod) => routeModule[allowedMethod]);

      return new Response(method === "HEAD" ? null : "Method Not Allowed", {
        status: 405,
        headers: allowedMethods.length ? { Allow: allowedMethods.join(", ") } : undefined,
      });
    }

    const request = createNextRequest(input instanceof Request ? input : url, init);

    const response = await handler(request, {
      params: resolveRouteParams(route, params, request, url),
    });
    if (method !== "HEAD" || !response.body) return response;

    // Next.js discards the stream without waiting for the producer to finish.
    void response.body.cancel().catch(() => undefined);

    return new Response(null, response);
  };

  return createRpcClient<T>(baseUrl, {
    ...clientOptions,
    cookieMode: clientOptions.cookieMode === "explicit" ? "explicit" : "managed",
    fetch: testFetch,
  });
}) as {
  <T extends RpcGeneratedPathStructure>(
    routes: readonly RpcTestRoute[],
    options?: RpcTestClientOptions & { cookieMode?: "managed" },
  ): DynamicPathProxyAsFunction<T, "managed">;
  <T extends RpcGeneratedPathStructure>(
    routes: readonly RpcTestRoute[],
    options: RpcTestClientOptions & { cookieMode: "explicit" },
  ): DynamicPathProxyAsFunction<T, "explicit">;
  <T extends RpcGeneratedPathStructure>(
    routes: readonly RpcTestRoute[],
    options: RpcTestClientOptions,
  ): DynamicPathProxyAsFunction<T, "explicit"> | DynamicPathProxyAsFunction<T, "managed">;
};

const createRpcTestPageRenderDispatcher = (pages: readonly RpcTestPage[], baseUrl: string) => {
  const lookup = createRouteLookup(pages, "page", baseUrl);

  return async (path: string, init?: RequestInit) => {
    const url = getInputUrl(path);
    const match = lookup(url.pathname);
    if (!match) throw new Error(`No rpc4next test page matched "${url.pathname}".`);

    const request = createNextRequest(url, init);
    const params = await resolveRouteParams(match.route, match.params, request, url);
    const searchParams = searchParamsToObject<RpcTestRouteParams>(url.searchParams);
    const pageModule = await match.route.load();

    return runWithRpcPageTestRequest(request, () =>
      pageModule.default({
        params: Promise.resolve(params),
        searchParams: Promise.resolve(searchParams),
      }),
    );
  };
};

/**
 * Creates a generated-path test client for rendering rpc4next page procedures in-process.
 *
 * The request context is intentionally limited to rpc4next page procedure `.headers()` /
 * `.cookies()` validation; user code that calls `next/headers` directly is outside this helper's
 * guarantees.
 */
export const createRpcTestPageClient = <T extends RpcGeneratedPathStructure>(
  pages: readonly RpcTestPage[],
  options: RpcTestPageRendererOptions = {},
) => {
  const { baseUrl = DEFAULT_TEST_BASE_URL } = options;
  const renderPage = createRpcTestPageRenderDispatcher(pages, baseUrl);
  const createPageClient = makeCreateRpc((key, context) => {
    if (key !== "$render") {
      return undefined;
    }

    return (renderOptions?: { url?: UrlOptions; init?: RequestInit }) => {
      const url = createUrl(
        context.paths,
        context.params as PathParamsInput,
        context.dynamicKeys,
      )(renderOptions?.url);

      return renderPage(url.path, renderOptions?.init);
    };
  });

  return createPageClient<T>(baseUrl) as RpcTestPageDynamicPathProxyAsFunction<T>;
};

type PageFileEntry = {
  file: string;
  pathname: string;
  load: () => Promise<{ default: (...args: never[]) => unknown }>;
  params?: RpcTestRouteParams | RpcTestRouteParamsResolver;
};
type PageFileHandler<T extends PageFileEntry> = Awaited<ReturnType<T["load"]>>["default"];
type PageFileQuery<T extends PageFileEntry> = T extends { queryType: infer Q }
  ? Q
  : InferPageQuery<PageFileHandler<T>>;
type PageSegmentParams<S extends string> = S extends `[[...${infer P}]]`
  ? { [K in P]?: string[] }
  : S extends `[...${infer P}]`
    ? { [K in P]: [string, ...string[]] }
    : S extends `[${infer P}]`
      ? { [K in P]: string | number }
      : object;
type PagePathParams<S extends string> = S extends `${infer Head}/${infer Tail}`
  ? PageSegmentParams<Head> & PagePathParams<Tail>
  : PageSegmentParams<S>;
type PageFileOptions<T extends PageFileEntry, P = PagePathParams<T["pathname"]>> = {
  init?: RequestInit;
} & (keyof P extends never
  ? { params?: never }
  : AllOptional<P> extends true
    ? { params?: P }
    : { params: P }) &
  ([PageFileQuery<T>] extends [never]
    ? { query?: never }
    : AllOptional<PageFileQuery<T>> extends true
      ? { query?: PageFileQuery<T> }
      : { query: PageFileQuery<T> });
type PageFileArgs<T extends PageFileEntry, O = PageFileOptions<T>> =
  AllOptional<O> extends true ? [options?: O] : [options: O];
type PageFileRenderer<T extends PageFileEntry> = (
  ...args: PageFileArgs<T>
) => Promise<Awaited<ReturnType<PageFileHandler<T>>>>;

export type RpcTestPageFileClient<T extends readonly PageFileEntry[]> = {
  page<const F extends T[number]["file"]>(
    file: F,
  ): {
    $render: PageFileRenderer<Extract<T[number], { file: F }>>;
  };
};

/** Creates a test client that selects a page by its generated manifest file identifier. */
export const createRpcTestPageFileClient = <const T extends readonly PageFileEntry[]>(
  pages: T,
  options: RpcTestPageRendererOptions = {},
): RpcTestPageFileClient<T> => ({
  page<const F extends T[number]["file"]>(file: F) {
    type Entry = Extract<T[number], { file: F }>;
    const page = pages.find((entry) => entry.file === file);
    if (!page) throw new Error(`No rpc4next test page file matched "${file}".`);
    const baseUrl = options.baseUrl ?? DEFAULT_TEST_BASE_URL;
    const render = createRpcTestPageRenderDispatcher([page as RpcTestPage], baseUrl);

    return {
      $render: (async (input?: {
        params?: Record<string, string | number | string[] | undefined>;
        query?: unknown;
        init?: RequestInit;
      }) => {
        const segments = page.pathname.split("/").filter(Boolean);
        const params: PathParamsInput = {};
        const dynamicKeys: string[] = [];
        const dynamicIndexes = new Set<number>();
        const paths = segments.map((segment, index) => {
          const param = parseRouteParam(segment);
          if (!param) return segment;
          const { name, prefix } = param;
          const key = prefix + encodeRouteParamName(name);
          dynamicKeys.push(key);
          dynamicIndexes.add(index + 1);
          params[key] =
            input?.params && Object.hasOwn(input.params, name) ? input.params[name] : undefined;

          return key;
        });
        const url = createUrl(
          [baseUrl, ...paths],
          params,
          dynamicKeys,
          dynamicIndexes,
        )({ query: input?.query } as UrlOptions);

        return render(url.path, input?.init);
      }) as PageFileRenderer<Entry>,
    };
  },
});
