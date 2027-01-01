import Link from "next/link";

import { RpcWalkthrough } from "./_components/rpc-walkthrough";
import { rpcClient } from "@/lib/rpc-client";

export default function HomePage() {
  return (
    <main>
      <h1>rpc4next integration app</h1>
      <p>This app verifies the rpc4next CLI output against a live Next.js app.</p>
      <RpcWalkthrough />
      <h2>More examples</h2>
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
          to see the page for the same user.
        </li>
      </ul>
      <h2>Diagnostics</h2>
      <Link href={rpcClient["procedure-examples"].$url().relativePath}>
        Compare inferred types with live responses
      </Link>
    </main>
  );
}
