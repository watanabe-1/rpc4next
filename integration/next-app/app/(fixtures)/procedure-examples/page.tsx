import { createRpcClient } from "rpc4next/client";

import type { PathStructure } from "@/generated/rpc";
import { serverRpcOrigin } from "@/lib/server-rpc-origin";

export const dynamic = "force-dynamic";

type ResponsePreview = {
  status: number;
  ok: boolean;
  contentType: string;
  location?: string;
  body: string;
};

type ExampleCard = {
  title: string;
  route: string;
  request: string;
  inferredType: string;
  whyItLooksLikeThat: string;
  runtime: ResponsePreview;
};

const readResponsePreview = async (response: Response): Promise<ResponsePreview> => {
  const contentType = response.headers.get("content-type") ?? "";
  const location = response.headers.get("location") ?? undefined;

  if (contentType.includes("application/json")) {
    return {
      status: response.status,
      ok: response.ok,
      contentType,
      location,
      body: JSON.stringify(await response.json(), null, 2),
    };
  }

  return {
    status: response.status,
    ok: response.ok,
    contentType,
    location,
    body: await response.text(),
  };
};

export default async function ProcedureExamplesPage() {
  const serverRpcClient = createRpcClient<PathStructure>(serverRpcOrigin(), {
    cookieMode: "explicit",
  });
  const [
    procedureContractResponse,
    procedureSubmitResponse,
    procedureGuardedResponse,
    procedureValidationBranchResponse,
    nativeResponse,
    redirectResponse,
  ] = await Promise.all([
    serverRpcClient.api["procedure-contract"]._userId("demo-user").$get({
      url: { query: { includePosts: "true" } },
    }),
    serverRpcClient.api["procedure-submit"].$post({
      body: { json: { title: "hello from procedure-examples" } },
      requestHeaders: {
        headers: { "x-procedure-test": "page-demo" },
        cookies: { session: "cookie-demo" },
      },
    }),
    serverRpcClient.api["procedure-guarded"]._userId("demo-user").$get({
      url: { query: { includeDrafts: "true" } },
      requestHeaders: {
        headers: { "x-demo-role": "editor" },
      },
    }),
    serverRpcClient.api["procedure-validation-branch"].$get({
      url: { query: { page: "0" } },
    }),
    serverRpcClient.api["next-native-response"].$get(),
    serverRpcClient.api["redirect-me"].$get(undefined, {
      init: { redirect: "manual" },
    }),
  ]);

  const examples: ExampleCard[] = [
    {
      title: "Narrow procedure GET",
      route: "/api/procedure-contract/[userId]",
      request: `const response = await rpcClient.api["procedure-contract"]
  ._userId("demo-user")
  .$get({ url: { query: { includePosts: "true" } } });`,
      inferredType: `type Response =
  | TypedRpcResponse<{
      ok: true;
      userId: string;
      includePosts: boolean;
      source: "procedure-contract";
      requestId: string;
    }, 200, "application/json">
  | TypedRpcResponse<{
      error: {
        code: "BAD_REQUEST";
        message: string;
        details?: unknown;
      };
    }, 400, "application/json">
  | TypedRpcResponse<InternalServerErrorBody, 500, "application/json">;`,
      whyItLooksLikeThat:
        "The procedure validates the path and query. Check response.ok before reading the user data because validation and shared error handlers can also return a response.",
      runtime: await readResponsePreview(procedureContractResponse),
    },
    {
      title: "POST with typed body, headers, and cookies",
      route: "/api/procedure-submit",
      request: `const response = await rpcClient.api["procedure-submit"].$post({
  body: { json: { title: "hello from procedure-examples" } },
  requestHeaders: {
    headers: { "x-procedure-test": "page-demo" },
    cookies: { session: "cookie-demo" },
  },
});`,
      inferredType: `type Response =
  | TypedRpcResponse<{
      ok: true;
      title: string;
      header: string;
      session: string;
      source: "procedure-submit";
    }, 201, "application/json">
  | TypedRpcResponse<{
      error: {
        code: "BAD_REQUEST";
        message: string;
        details?: unknown;
      };
    }, 400, "application/json">
  | TypedRpcResponse<InternalServerErrorBody, 500, "application/json">;`,
      whyItLooksLikeThat:
        "The request needs a JSON title, a header, and a session cookie. The client infers the 201 response body from the handler's return value. This route has no output schema.",
      runtime: await readResponsePreview(procedureSubmitResponse),
    },
    {
      title: "Shared guardedRouteProcedure adds richer error unions",
      route: "/api/procedure-guarded/[userId]",
      request: `const response = await rpcClient.api["procedure-guarded"]
  ._userId("demo-user")
  .$get({
    url: { query: { includeDrafts: "true" } },
    requestHeaders: { headers: { "x-demo-role": "editor" } },
  });`,
      inferredType: `type Response =
  | TypedRpcResponse<SuccessBody, 200, "application/json">
  | TypedRpcResponse<BadRequestBody, 400, "application/json">
  | TypedRpcResponse<InternalServerErrorBody, 500, "application/json">
  | TypedRpcResponse<UnauthorizedBody, 401, "application/json">
  | TypedRpcResponse<PlanRequiredBody, 402, "application/json">
  | TypedRpcResponse<ForbiddenSuspendedBody, 403, "application/json">
  | TypedRpcResponse<ForbiddenEditorOnlyBody, 403, "application/json">;`,
      whyItLooksLikeThat:
        "The route extends a shared guardedRouteProcedure, so shared auth/context/error contracts and route-local FORBIDDEN variants all survive into the generated client type.",
      runtime: await readResponsePreview(procedureGuardedResponse),
    },
    {
      title: "Custom validation branch via raw NextResponse.json(...)",
      route: "/api/procedure-validation-branch",
      request: `const response = await rpcClient.api["procedure-validation-branch"].$get({
  url: { query: { page: "0" } },
});`,
      inferredType: `type Response =
  | TypedRpcResponse<{
      ok: true;
      source: "procedure-validation-branch";
      page: number;
    }, 200, "application/json">
  | TypedRpcResponse<BadRequestBody, 400, "application/json">
  | TypedRpcResponse<{
      ok: false;
      source: "procedure-validation-branch";
      target: "query";
      issueCount: number;
      receivedPage?: string;
    }, HttpStatusCode, ContentType>
  | TypedRpcResponse<InternalServerErrorBody, 500, "application/json">;`,
      whyItLooksLikeThat:
        "This route returns the custom validation branch through raw NextResponse.json(...), so the body shape survives but status/content-type stay broad compared with response.json(...).",
      runtime: await readResponsePreview(procedureValidationBranchResponse),
    },
    {
      title: "Plain Response.json route stays broad",
      route: "/api/next-native-response",
      request: `const response = await rpcClient.api["next-native-response"].$get();`,
      inferredType: `type Response = TypedRpcResponse<
  unknown,
  HttpStatusCode,
  ContentType
>;`,
      whyItLooksLikeThat:
        "This route is a plain App Router handler that returns Response.json(...) without procedure contracts, so the generated client only knows it is some HTTP response.",
      runtime: await readResponsePreview(nativeResponse),
    },
    {
      title: "Redirect helper keeps an exact redirect type",
      route: "/api/redirect-me",
      request: `const response = await rpcClient.api["redirect-me"].$get(undefined, {
  init: { redirect: "manual" },
});`,
      inferredType: `type Response =
  | TypedRpcResponse<undefined, 307, "">
  | TypedRpcResponse<BadRequestBody, 400, "application/json">
  | TypedRpcResponse<InternalServerErrorBody, 500, "application/json">;`,
      whyItLooksLikeThat:
        "response.redirect(...) is a typed helper, so both the route and the generated client keep the exact redirect status while preserving the shared default error branch.",
      runtime: await readResponsePreview(redirectResponse),
    },
  ];

  return (
    <main>
      <h1>Procedure examples</h1>
      <p>
        This page calls the live integration routes through <code>rpcClient</code>. The examples run
        on the server and set <code>cookieMode</code> to <code>"explicit"</code> so the POST request
        can supply its own session cookie.
      </p>
      <pre>{`const rpcClient = createRpcClient<PathStructure>(serverRpcOrigin(), {
  cookieMode: "explicit",
});`}</pre>
      <p>
        Each request produces one response. Compare its status with the possible responses listed
        above it. For example, the guarded request omits the user header, so it returns 401.
      </p>
      {examples.map((example) => (
        <section key={example.title}>
          <h2>{example.title}</h2>
          <p>
            Route: <code>{example.route}</code>
          </p>
          <p>{example.whyItLooksLikeThat}</p>
          <h3>Request</h3>
          <pre>{example.request}</pre>
          <h3>Inferred response type</h3>
          <pre>{example.inferredType}</pre>
          <h3>Runtime result from this page render</h3>
          <ul>
            <li>
              status: <code>{example.runtime.status}</code>
            </li>
            <li>
              ok: <code>{String(example.runtime.ok)}</code>
            </li>
            <li>
              content-type: <code>{example.runtime.contentType || "(none)"}</code>
            </li>
            <li>
              location: <code>{example.runtime.location ?? "(none)"}</code>
            </li>
          </ul>
          <pre>{example.runtime.body || "(empty body)"}</pre>
        </section>
      ))}
    </main>
  );
}
