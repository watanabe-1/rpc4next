import { createRpcClient } from "rpc4next/client";

import { appPageProcedure } from "../../_rpc/page-procedure";
import { routeContract } from "./route-contract";
import type { PathStructure } from "@/generated/rpc";
import { serverRpcOrigin } from "@/lib/server-rpc-origin";

export const dynamic = "force-dynamic";

async function loadGuardedUser(role: "reader" | "editor", plan: "free" | "pro") {
  const rpc = createRpcClient<PathStructure>(serverRpcOrigin());
  const response = await rpc.api["procedure-guarded"]._userId("demo-user").$get({
    url: { query: { includeDrafts: "true" } },
    requestHeaders: {
      headers: { "x-demo-user": "demo-user", "x-demo-role": role, "x-demo-plan": plan },
    },
  });

  // Narrow the response before reading its body to retain each branch's payload type.
  if (response.ok) {
    const user = await response.json();

    return (
      <p>
        User {user.userId}: {user.role}, {user.plan} plan, drafts {String(user.includeDrafts)}
      </p>
    );
  }

  // A status can select a specific error payload, including its typed details.
  if (response.status === 403) {
    const { error } = await response.json();

    return <p>Access denied: {error.details?.reason ?? error.message}</p>;
  }

  const { error } = await response.json();
  // The error code also discriminates the remaining error envelope union.
  if (error.code === "PLAN_REQUIRED") {
    return <p>Upgrade required: {error.details?.reason ?? error.message}</p>;
  }

  return (
    <p>
      {error.code}: {error.message}
    </p>
  );
}

export default appPageProcedure.forRoute(routeContract).page(async () => {
  const rpc = createRpcClient<PathStructure>(serverRpcOrigin());

  const response = await rpc.api["procedure-contract"]._userId("demo-user").$get({
    url: { query: { includePosts: "true" } },
  });
  if (!response.ok) {
    const { error } = await response.json();

    return (
      <main>
        <h1>Could not load user</h1>
        <p>
          {error.code}: {error.message}
        </p>
      </main>
    );
  }
  const user = await response.json();
  const errorResponse = await rpc.api["procedure-defaults-error"].$get({
    url: { query: { mode: "deny" } },
  });
  let expectedError;
  if (errorResponse.ok) {
    const data = await errorResponse.json();
    expectedError = <p>Request allowed: {data.source}</p>;
  } else {
    const { error } = await errorResponse.json();
    if (error.code === "FORBIDDEN") {
      expectedError = (
        <p>
          {error.code}: {error.details?.reason ?? error.message}
        </p>
      );
    } else {
      expectedError = (
        <p>
          {error.code}: {error.message}
        </p>
      );
    }
  }
  const textResponse = await rpc.api["procedure-response-text"].$get({
    url: { query: { name: "demo-user" } },
  });
  if (!textResponse.ok) throw new Error(`Text request failed: ${textResponse.status}`);
  const text = await textResponse.text();
  const fileResponse = await rpc.api["procedure-file-download"].$get();
  if (!fileResponse.ok) throw new Error(`File request failed: ${fileResponse.status}`);
  const blob = await fileResponse.blob();
  const file = {
    contentDisposition: fileResponse.headers.get("content-disposition"),
    contentType: fileResponse.headers.get("content-type"),
    text: await blob.text(),
  };

  return (
    <main>
      <h1>Typed Response handling examples</h1>
      <p>
        Branch on response.ok before reading the body. Use status or error.code to narrow errors.
      </p>
      <section>
        <h2>JSON response</h2>
        <p>
          User {user.userId}: posts {String(user.includePosts)}, source {user.source}
        </p>
      </section>
      <section>
        <h2>Expected error response</h2>
        {expectedError}
      </section>
      <section>
        <h2>Guarded user success</h2>
        {await loadGuardedUser("editor", "pro")}
      </section>
      <section>
        <h2>Forbidden error by status</h2>
        {await loadGuardedUser("reader", "pro")}
      </section>
      <section>
        <h2>Plan error by code</h2>
        {await loadGuardedUser("editor", "free")}
      </section>
      <section>
        <h2>Text response</h2>
        <pre>{text}</pre>
      </section>
      <section>
        <h2>File download response</h2>
        <pre>{JSON.stringify(file, null, 2)}</pre>
      </section>
    </main>
  );
});
