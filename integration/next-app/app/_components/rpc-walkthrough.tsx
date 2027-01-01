"use client";

import { useActionState, useEffect, useState } from "react";
import { createRpcClient } from "rpc4next/client";

import type { PathStructure } from "@/generated/rpc";

const client = createRpcClient<PathStructure>(process.env.NEXT_PUBLIC_RPC_BASE_PATH ?? "");

export function RpcWalkthrough() {
  const [ready, setReady] = useState(false);
  const [includePosts, setIncludePosts] = useState(true);
  const [title, setTitle] = useState("");
  const userEndpoint = client.api.users._userId("demo-user");
  const query = { includePosts: includePosts ? "true" : "false" } as const;

  useEffect(() => {
    setReady(true);
  }, []);

  const [userResult, loadUser, loading] = useActionState(async () => {
    try {
      const response = await userEndpoint.$get({ url: { query } });
      if (!response.ok) {
        const { error } = await response.json();

        return `${response.status} ${error.code}: ${error.message}`;
      }
      const user = await response.json();

      return `${response.status} OK · ${user.userId} · includePosts=${user.includePosts}`;
    } catch {
      return "Could not load the user. Try again.";
    }
  }, "");

  const [postResult, createPost, creating] = useActionState(async () => {
    try {
      const response = await client.api.posts.$post({ body: { json: { title: title.trim() } } });
      if (!response.ok) {
        const { error } = await response.json();
        const message = error.code === "BAD_REQUEST" ? "Enter a post title." : error.message;

        return `${response.status} ${error.code}: ${message}`;
      }
      const post = await response.json();

      return `${response.status} Created · ${post.title}`;
    } catch {
      return "Could not create the post. Try again.";
    }
  }, "");

  return (
    <>
      <h2>1. Read a user</h2>
      <p>
        GET <code>{userEndpoint.$url({ query }).path}</code>
      </p>
      <form action={loadUser}>
        <label>
          <input
            type="checkbox"
            checked={includePosts}
            onChange={(event) => setIncludePosts(event.target.checked)}
          />
          Include posts
        </label>{" "}
        <button type="submit" disabled={!ready || loading}>
          Load user
        </button>{" "}
        {!loading && userResult && "Last response "}
        <output aria-label="User response">{loading ? "Loading…" : userResult}</output>
      </form>
      <h2>2. Create a post</h2>
      <p>The demo returns the title without saving it. Leave it blank to see a validation error.</p>
      <p>
        POST <code>{client.api.posts.$url().path}</code>
      </p>
      <form action={createPost}>
        <label>
          Post title <input value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>{" "}
        <button type="submit" disabled={!ready || creating}>
          Create post
        </button>{" "}
        {!creating && postResult && "Last response "}
        <output aria-label="Post response">{creating ? "Submitting…" : postResult}</output>
      </form>
    </>
  );
}
