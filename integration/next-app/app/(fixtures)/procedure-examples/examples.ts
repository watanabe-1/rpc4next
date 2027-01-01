import { createRpcClient } from "rpc4next/client";
import type { HttpStatusCode } from "rpc4next/server";

import type { PathStructure } from "@/generated/rpc";
import { serverRpcOrigin } from "@/lib/server-rpc-origin";

// A raw Response can widen the entire union. Only list individual statuses
// when the method declares a narrower set of statuses.
type StatusGuide<R extends Response> = HttpStatusCode extends R["status"]
  ? "HttpStatusCode"
  : Record<R["status"], string>;

async function example<
  M extends "$get" | "$post",
  T extends Record<M, (...args: never[]) => Promise<Response>>,
>(
  endpoint: T,
  method: M,
  args: Parameters<T[M]>,
  details: {
    title: string;
    explanation: string;
    statuses: StatusGuide<Awaited<ReturnType<T[M]>>>;
  },
) {
  const call: (...input: Parameters<T[M]>) => Promise<Response> = endpoint[method];
  const response = await call(...args);
  const url = new URL(response.url);
  const contentType = response.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json")
    ? JSON.stringify(await response.json(), null, 2)
    : await response.text();

  return {
    ...details,
    method,
    path: url.pathname + url.search,
    // Only fixture literals belong here. Never display incoming headers or cookies.
    arguments: args.map((arg) => JSON.stringify(arg, null, 2) ?? "undefined").join(", "),
    status: response.status,
    ok: response.ok,
    contentType,
    location: response.headers.get("location"),
    body,
  };
}

export function loadExamples() {
  const { api } = createRpcClient<PathStructure>(serverRpcOrigin(), { cookieMode: "explicit" });

  return Promise.all([
    example(
      api["procedure-contract"]._userId("demo-user"),
      "$get",
      [{ url: { query: { includePosts: "true" } } }],
      {
        title: "Narrow procedure GET",
        explanation:
          "The procedure validates the user ID, query and response body. Check response.ok before reading the user data.",
        statuses: {
          200: "User with a request ID",
          400: "BAD_REQUEST",
          500: "INTERNAL_SERVER_ERROR",
        },
      },
    ),
    example(
      api["procedure-submit"],
      "$post",
      [
        {
          body: { json: { title: "hello from procedure-examples" } },
          requestHeaders: {
            headers: { "x-procedure-test": "page-demo" },
            cookies: { session: "cookie-demo" },
          },
        },
      ],
      {
        title: "POST with typed body, headers, and cookies",
        explanation:
          "The handler returns the submitted title, header and dummy cookie. The client infers the 201 body from that return value without an output schema.",
        statuses: { 201: "Submission accepted", 400: "BAD_REQUEST", 500: "INTERNAL_SERVER_ERROR" },
      },
    ),
    example(
      api["procedure-guarded"]._userId("demo-user"),
      "$get",
      [
        {
          url: { query: { includeDrafts: "true" } },
          requestHeaders: { headers: { "x-demo-role": "editor" } },
        },
      ],
      {
        title: "Shared guardedRouteProcedure adds richer error unions",
        explanation:
          "The editor role alone cannot identify a user. Omitting x-demo-user triggers the shared 401 response before the handler runs.",
        statuses: {
          200: "Authorized user",
          400: "BAD_REQUEST",
          500: "INTERNAL_SERVER_ERROR",
          401: "UNAUTHORIZED",
          402: "PLAN_REQUIRED",
          403: "FORBIDDEN (suspended_account or editor_only)",
        },
      },
    ),
    example(api["procedure-validation-branch"], "$get", [{ url: { query: { page: "0" } } }], {
      title: "Custom validation branch via raw NextResponse.json(...)",
      explanation:
        "Page numbers start at 1. The custom handler returns 422 for page 0. NextResponse.json preserves the payload shape but leaves the status and content type broad.",
      statuses: "HttpStatusCode",
    }),
    example(api["next-native-response"], "$get", [], {
      title: "Plain Response.json route stays broad",
      explanation:
        "The native handler returns JSON, but the generated response body is unknown. Validate it before accessing fields.",
      statuses: "HttpStatusCode",
    }),
    example(api["redirect-me"], "$get", [undefined, { init: { redirect: "manual" } }], {
      title: "Redirect helper keeps an exact redirect type",
      explanation:
        "Manual redirect handling exposes the original 307 and Location header. The redirect has no response body.",
      statuses: { 307: "Temporary redirect", 400: "BAD_REQUEST", 500: "INTERNAL_SERVER_ERROR" },
    }),
  ]);
}
