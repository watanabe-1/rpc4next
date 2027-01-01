import Link from "next/link";

import { loadExamples } from "./examples";
import { rpcClient } from "@/lib/rpc-client";

export const dynamic = "force-dynamic";

export default async function ProcedureExamplesPage() {
  const examples = await loadExamples();

  return (
    <main>
      <h1>Procedure examples</h1>
      <p>
        This page calls the live integration routes through <code>rpcClient</code>. Compare the
        statuses TypeScript allows with the single response each request produced. See{" "}
        <Link href={rpcClient["response-handling"].$url().relativePath}>
          typed response handling
        </Link>{" "}
        for application code.
      </p>
      <p>
        The server uses <code>cookieMode: "explicit"</code> to send a dummy session cookie.
      </p>
      {examples.map((example) => (
        <section key={example.title} aria-label={example.title}>
          <h2>{example.title}</h2>
          <p>{example.explanation}</p>
          <h3>Request URL and method arguments</h3>
          <code>{example.path}</code>
          <pre>
            {example.method}({example.arguments})
          </pre>
          <h3>Inferred response statuses</h3>
          {example.statuses === "HttpStatusCode" ? (
            <p>
              <code>HttpStatusCode</code> includes the full range of supported statuses.
            </p>
          ) : (
            <ul>
              {Object.entries(example.statuses).map(([status, label]) => (
                <li key={status}>
                  {status} {label}
                </li>
              ))}
            </ul>
          )}
          <h3>Live response</h3>
          <dl>
            <dt>Status</dt>
            <dd>{example.status}</dd>
            <dt>OK</dt>
            <dd>{String(example.ok)}</dd>
            <dt>Content-Type</dt>
            <dd>{example.contentType || "(none)"}</dd>
            {example.location && (
              <>
                <dt>Location</dt>
                <dd>{example.location}</dd>
              </>
            )}
          </dl>
          <pre>{example.body || "(empty body)"}</pre>
        </section>
      ))}
    </main>
  );
}
