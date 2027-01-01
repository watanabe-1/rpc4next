import Link from "next/link";

import { rpcClient } from "@/lib/rpc-client";

export default function HomePage() {
  const userUrl = rpcClient.api.users
    ._userId("demo-user")
    .$url({ query: { includePosts: "true" } });

  return (
    <main>
      <h1>rpc4next integration app</h1>
      <p>This app verifies the rpc4next CLI output against a live Next.js app.</p>
      <h2>Examples</h2>
      <ul>
        <li>
          <Link href={rpcClient["response-handling"].$url().relativePath}>
            Handle typed responses
          </Link>{" "}
          by checking success and error statuses before reading the body.
        </li>
        <li>
          <Link href={rpcClient.users._id("demo-user").$url().relativePath}>
            Open generated user
          </Link>{" "}
          and compare the page URL with the API URL <code>{userUrl.relativePath}</code>.
        </li>
      </ul>
      <h2>Diagnostics</h2>
      <Link href={rpcClient["procedure-examples"].$url().relativePath}>
        Compare inferred types with live responses
      </Link>
    </main>
  );
}
