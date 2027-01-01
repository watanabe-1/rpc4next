"use client";

import { useEffect, useState } from "react";
import { createRpcClient } from "rpc4next/client";

import type { PathStructure } from "@/generated/rpc";

const client = createRpcClient<PathStructure>(process.env.NEXT_PUBLIC_RPC_BASE_PATH ?? "", {
  cookieMode: "managed",
});

type ResultState = {
  users: string;
  posts: string;
  requestMeta: string;
  invalidUsers: string;
  procedureGuarded: string;
  procedureForbidden: string;
};

const initialResult: ResultState = {
  users: "idle",
  posts: "idle",
  requestMeta: "idle",
  invalidUsers: "idle",
  procedureGuarded: "idle",
  procedureForbidden: "idle",
};

// Only format bodies after the caller has read them with the generated response type.
const formatResult = (response: { ok: boolean; status: number }, body: unknown) => {
  return JSON.stringify({
    ok: response.ok,
    status: response.status,
    body,
  });
};

export default function E2eClientPage() {
  const [result, setResult] = useState<ResultState>(initialResult);
  const [guardedMessage, setGuardedMessage] = useState("idle");
  const [forbiddenMessage, setForbiddenMessage] = useState("idle");
  const [hydrated, setHydrated] = useState(false);

  // Playwright waits for enabled buttons before clicking the server-rendered page.
  useEffect(() => {
    setHydrated(true);
  }, []);

  const runOnClick = (action: () => Promise<void>) => () => {
    void action();
  };

  return (
    <main>
      <h1>rpc4next browser client e2e</h1>
      <button
        type="button"
        disabled={!hydrated}
        onClick={runOnClick(async () => {
          const response = await client.api.users._userId("browser-user").$get({
            url: { query: { includePosts: "true" } },
          });
          if (!response.ok) {
            const error = await response.json();
            setResult((current) => ({ ...current, users: formatResult(response, error) }));

            return;
          }
          const user = await response.json();
          setResult((current) => ({
            ...current,
            users: formatResult(response, {
              ok: user.ok,
              userId: user.userId,
              includePosts: user.includePosts,
            }),
          }));
        })}
      >
        call users
      </button>
      <button
        type="button"
        disabled={!hydrated}
        onClick={runOnClick(async () => {
          const response = await client.api.posts.$post({
            body: { json: { title: "browser-title" } },
          });
          if (!response.ok) {
            const error = await response.json();
            setResult((current) => ({ ...current, posts: formatResult(response, error) }));

            return;
          }
          const post = await response.json();
          setResult((current) => ({
            ...current,
            posts: formatResult(response, { ok: post.ok, title: post.title }),
          }));
        })}
      >
        call posts
      </button>
      <button
        type="button"
        disabled={!hydrated}
        onClick={runOnClick(async () => {
          const response = await client.api["request-meta"].$get({
            requestHeaders: {
              headers: { "x-integration-test": "browser-header" },
            },
          });
          if (!response.ok) {
            const error = await response.json();
            setResult((current) => ({ ...current, requestMeta: formatResult(response, error) }));

            return;
          }
          const meta = await response.json();
          setResult((current) => ({
            ...current,
            requestMeta: formatResult(response, { header: meta.header, session: meta.session }),
          }));
        })}
      >
        call request-meta
      </button>
      <button
        type="button"
        disabled={!hydrated}
        onClick={runOnClick(async () => {
          const response = await client.api.users._userId("browser-user").$get({
            url: { query: { includePosts: "maybe" as unknown as "true" } },
          });
          if (!response.ok) {
            const error = await response.json();
            setResult((current) => ({ ...current, invalidUsers: formatResult(response, error) }));

            return;
          }
          const user = await response.json();
          setResult((current) => ({ ...current, invalidUsers: formatResult(response, user) }));
        })}
      >
        call invalid users
      </button>
      <button
        type="button"
        disabled={!hydrated}
        onClick={runOnClick(async () => {
          const response = await client.api["procedure-guarded"]._userId("browser-user").$get({
            url: { query: { includeDrafts: "true" } },
            requestHeaders: {
              headers: {
                "x-demo-user": "browser-user",
                "x-demo-role": "editor",
                "x-trace-id": "trace-browser",
              },
            },
          });
          if (!response.ok) {
            const body = await response.json();
            setGuardedMessage(`${body.error.code}: ${body.error.message}`);
            setResult((current) => ({
              ...current,
              procedureGuarded: formatResult(response, body),
            }));

            return;
          }
          const user = await response.json();
          setGuardedMessage(`User ${user.userId}: ${user.role}, ${user.plan} plan`);
          setResult((current) => ({ ...current, procedureGuarded: formatResult(response, user) }));
        })}
      >
        call guarded procedure
      </button>
      <button
        type="button"
        disabled={!hydrated}
        onClick={runOnClick(async () => {
          const response = await client.api["procedure-guarded"]._userId("browser-user").$get({
            url: { query: { includeDrafts: "true" } },
            requestHeaders: {
              headers: { "x-demo-user": "browser-user" },
            },
          });
          if (!response.ok) {
            const body = await response.json();
            if (body.error.code === "FORBIDDEN") {
              setForbiddenMessage(
                `Access denied: ${body.error.details?.reason ?? body.error.message}`,
              );
            } else {
              setForbiddenMessage(`${body.error.code}: ${body.error.message}`);
            }
            setResult((current) => ({
              ...current,
              procedureForbidden: formatResult(response, body),
            }));

            return;
          }
          const user = await response.json();
          setForbiddenMessage(`User ${user.userId}: ${user.role}, ${user.plan} plan`);
          setResult((current) => ({
            ...current,
            procedureForbidden: formatResult(response, user),
          }));
        })}
      >
        call forbidden procedure
      </button>
      <pre data-testid="users-result">{result.users}</pre>
      <pre data-testid="posts-result">{result.posts}</pre>
      <pre data-testid="request-meta-result">{result.requestMeta}</pre>
      <pre data-testid="invalid-users-result">{result.invalidUsers}</pre>
      <pre data-testid="procedure-guarded-result">{result.procedureGuarded}</pre>
      <p data-testid="procedure-guarded-message">{guardedMessage}</p>
      <pre data-testid="procedure-forbidden-result">{result.procedureForbidden}</pre>
      <p data-testid="procedure-forbidden-message">{forbiddenMessage}</p>
    </main>
  );
}
