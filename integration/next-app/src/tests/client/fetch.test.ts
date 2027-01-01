import { createRpcClient } from "rpc4next/client";
import { describe, expect, it } from "vitest";

import type { PathStructure } from "../../generated/rpc";

type FetchCall = {
  input: RequestInfo | URL;
  init?: RequestInit;
};

const baseUrl = "http://127.0.0.1:3000";
const requestInputToString = (input: RequestInfo | URL) =>
  typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

describe("Generated client fetch requests", () => {
  it("calls GET against the generated dynamic API route", async () => {
    const calls: FetchCall[] = [];
    const client = createRpcClient<PathStructure>(baseUrl, {
      fetch: async (input, init) => {
        calls.push({ input, init });

        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });

    const response = await client.api.users
      ._userId("smoke-user")
      .$get({ url: { query: { includePosts: "false" } } });

    expect(response.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.input ? requestInputToString(calls[0].input) : undefined).toBe(
      `${baseUrl}/api/users/smoke-user?includePosts=false`,
    );
    expect(calls[0]?.init?.method).toBe("GET");
  });

  it("encodes dynamic API params before issuing GET requests", async () => {
    const calls: FetchCall[] = [];
    const client = createRpcClient<PathStructure>(baseUrl, {
      fetch: async (input, init) => {
        calls.push({ input, init });

        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });

    const response = await client.api.users
      ._userId("user with/slash")
      .$get({ url: { query: { includePosts: "true" } } });

    expect(response.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.input ? requestInputToString(calls[0].input) : undefined).toBe(
      `${baseUrl}/api/users/user%20with%2Fslash?includePosts=true`,
    );
    expect(calls[0]?.init?.method).toBe("GET");
  });

  it("calls POST against the generated static API route with JSON body", async () => {
    const calls: FetchCall[] = [];
    const client = createRpcClient<PathStructure>(baseUrl, {
      fetch: async (input, init) => {
        calls.push({ input, init });

        return new Response(JSON.stringify({ ok: true }), {
          status: 201,
          headers: { "content-type": "application/json" },
        });
      },
    });

    const response = await client.api.posts.$post({
      body: { json: { title: "runtime test" } },
    });

    expect(response.status).toBe(201);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.input ? requestInputToString(calls[0].input) : undefined).toBe(
      `${baseUrl}/api/posts`,
    );
    expect(calls[0]?.init?.method).toBe("POST");
    expect(calls[0]?.init?.body).toBe('{"title":"runtime test"}');
  });
});
