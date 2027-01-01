import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { POST } from "../../../app/api/posts/route";
import { GET } from "../../../app/api/users/[userId]/route";

describe("Route params, query, body and request metadata", () => {
  it("serves the users route through the real GET handler", async () => {
    const request = new NextRequest("http://127.0.0.1:3000/api/users/smoke-user?includePosts=true");

    const response = await GET(request, {
      params: Promise.resolve({ userId: "smoke-user" }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      ok: true,
      userId: "smoke-user",
      includePosts: true,
    });
  });

  it("serves a procedure-based dynamic route with params and query", async () => {
    const { GET: procedureContractGet } =
      await import("../../../app/api/procedure-contract/[userId]/route");
    const response = await procedureContractGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/procedure-contract/procedure-user?includePosts=true",
      ),
      { params: Promise.resolve({ userId: "procedure-user" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      ok: true,
      userId: "procedure-user",
      includePosts: true,
      source: "procedure-contract",
      requestId: "procedure-ctx",
    });
  });

  it("serves the posts route through the real POST handler", async () => {
    const request = new NextRequest("http://127.0.0.1:3000/api/posts", {
      method: "POST",
      body: JSON.stringify({ title: "server integration" }),
      headers: {
        "content-type": "application/json",
      },
    });

    const response = await POST(request, {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(201);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      ok: true,
      title: "server integration",
    });
  });

  it("reads validated headers and cookies through the real GET handler chain", async () => {
    const { GET: requestMetaGet } = await import("../../../app/api/request-meta/route");
    const response = await requestMetaGet(
      new NextRequest("http://127.0.0.1:3000/api/request-meta", {
        headers: {
          "x-integration-test": "header-ok",
          cookie: "session=cookie-ok",
        },
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      header: "header-ok",
      session: "cookie-ok",
    });
  });

  it("serves a procedure-based POST route with json, headers, and cookies", async () => {
    const { POST: procedureSubmitPost } = await import("../../../app/api/procedure-submit/route");
    const response = await procedureSubmitPost(
      new NextRequest("http://127.0.0.1:3000/api/procedure-submit", {
        method: "POST",
        body: JSON.stringify({ title: "procedure-submit" }),
        headers: {
          "content-type": "application/json",
          "x-procedure-test": "header-ok",
          cookie: "session=cookie-ok",
        },
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      title: "procedure-submit",
      header: "header-ok",
      session: "cookie-ok",
      source: "procedure-submit",
    });
  });

  it.each([{ tags: [] }, { tags: ["alpha"] }, { tags: ["alpha", "beta"] }])(
    "serves multipart form-data with tags $tags",
    async ({ tags }) => {
      const { POST: procedureFormDataPost } =
        await import("../../../app/api/procedure-form-data/route");
      const formData = new FormData();
      formData.set("displayName", "demo-user");
      formData.set("avatar", new File(["avatar-bytes"], "avatar.png", { type: "image/png" }));
      for (const tag of tags) formData.append("tags", tag);

      const response = await procedureFormDataPost(
        new NextRequest("http://127.0.0.1:3000/api/procedure-form-data", {
          method: "POST",
          body: formData,
        }),
        { params: Promise.resolve({}) },
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        ok: true,
        displayName: "demo-user",
        filename: "avatar.png",
        tags,
        source: "procedure-form-data",
      });
    },
  );
});
