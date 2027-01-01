import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { POST } from "../../../app/api/posts/route";
import { GET } from "../../../app/api/users/[userId]/route";

type ValidationErrorPayload = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

const expectValidationErrorPayload = (payload: unknown): ValidationErrorPayload => {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("error" in payload) ||
    typeof payload.error !== "object" ||
    payload.error === null ||
    !("code" in payload.error) ||
    typeof payload.error.code !== "string" ||
    !("message" in payload.error) ||
    typeof payload.error.message !== "string"
  ) {
    throw new Error("Expected a validation error payload");
  }

  return payload as ValidationErrorPayload;
};

describe("Route validation and error handling", () => {
  it("runs validator-stage customization in the integration fixture", async () => {
    const { GET: procedureValidationBranchGet } =
      await import("../../../app/api/procedure-validation-branch/route");
    const response = await procedureValidationBranchGet(
      new NextRequest("http://127.0.0.1:3000/api/procedure-validation-branch?page=0"),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      source: "procedure-validation-branch",
      target: "query",
      issueCount: 1,
      receivedPage: "0",
    });
  });

  it("returns a validation error for unsupported users query values", async () => {
    const request = new NextRequest(
      "http://127.0.0.1:3000/api/users/smoke-user?includePosts=maybe",
    );

    const response = await GET(request, {
      params: Promise.resolve({ userId: "smoke-user" }),
    });

    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("application/json");

    const payload = await response.json();
    const errorPayload = expectValidationErrorPayload(payload);
    expect(errorPayload.error.code).toBe("BAD_REQUEST");
    expect(errorPayload.error.message).toContain("true");
    expect(errorPayload.error.message).toContain("false");
    expect(errorPayload.error.details).toEqual({
      target: "query",
      issues: [
        {
          message: expect.stringContaining("true"),
          path: ["includePosts"],
        },
      ],
    });
  });

  it("returns a validation error for invalid post bodies", async () => {
    const request = new NextRequest("http://127.0.0.1:3000/api/posts", {
      method: "POST",
      body: JSON.stringify({ title: "" }),
      headers: {
        "content-type": "application/json",
      },
    });

    const response = await POST(request, {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("application/json");

    const payload = await response.json();
    const errorPayload = expectValidationErrorPayload(payload);
    expect(errorPayload.error.code).toBe("BAD_REQUEST");
    expect(errorPayload.error.message).toContain(">=1");
    expect(errorPayload.error.details).toEqual({
      target: "json",
      issues: [
        {
          message: expect.stringContaining(">=1"),
          path: ["title"],
        },
      ],
    });
  });

  it("rejects an oversized procedure form-data file through schema validation", async () => {
    const { POST: procedureFormDataPost } =
      await import("../../../app/api/procedure-form-data/route");
    const formData = new FormData();
    formData.set("displayName", "demo-user");
    formData.set(
      "avatar",
      new File([new Uint8Array(2 * 1024 * 1024 + 1)], "avatar.png", { type: "image/png" }),
    );

    const response = await procedureFormDataPost(
      new NextRequest("http://127.0.0.1:3000/api/procedure-form-data", {
        method: "POST",
        body: formData,
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(400);
    const payload = expectValidationErrorPayload(await response.json());
    expect(payload.error.code).toBe("BAD_REQUEST");
    expect(payload.error.message).toBe("Avatar file is too large.");
    expect(payload.error.details).toEqual({
      target: "formData",
      issues: [
        {
          message: "Avatar file is too large.",
          path: ["avatar"],
        },
      ],
    });
  });

  it("rejects an unsupported procedure form-data file type through schema validation", async () => {
    const { POST: procedureFormDataPost } =
      await import("../../../app/api/procedure-form-data/route");
    const formData = new FormData();
    formData.set("displayName", "demo-user");
    formData.set("avatar", new File(["avatar-bytes"], "avatar.gif", { type: "image/gif" }));

    const response = await procedureFormDataPost(
      new NextRequest("http://127.0.0.1:3000/api/procedure-form-data", {
        method: "POST",
        body: formData,
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(400);
    const payload = expectValidationErrorPayload(await response.json());
    expect(payload.error.code).toBe("BAD_REQUEST");
    expect(payload.error.message).toBe("Avatar file type is not supported.");
    expect(payload.error.details).toEqual({
      target: "formData",
      issues: [
        {
          message: "Avatar file type is not supported.",
          path: ["avatar"],
        },
      ],
    });
  });

  it("normalizes invalid procedure output as an INTERNAL_SERVER_ERROR envelope", async ({
    onTestFinished,
  }) => {
    const { GET: procedureInvalidOutputGet } =
      await import("../../../app/api/procedure-invalid-output/route");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    onTestFinished(() => log.mockRestore());
    const response = await procedureInvalidOutputGet(
      new NextRequest("http://127.0.0.1:3000/api/procedure-invalid-output"),
      { params: Promise.resolve({}) },
    );

    expect(log.mock.calls).toEqual([["[rpc4next] Unexpected procedure error"]]);
    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Internal server error",
      },
    });
  });

  it("applies the shared procedure defaults error formatter to procedure routes", async () => {
    const { GET: procedureDefaultsErrorGet } =
      await import("../../../app/api/procedure-defaults-error/route");
    const response = await procedureDefaultsErrorGet(
      new NextRequest("http://127.0.0.1:3000/api/procedure-defaults-error?mode=deny"),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "FORBIDDEN",
        message: "Procedure defaults formatter denied the request.",
        details: {
          reason: "defaults_formatter",
        },
      },
    });
  });

  it("returns a validation error when required request metadata is missing", async () => {
    const { GET: requestMetaGet } = await import("../../../app/api/request-meta/route");
    const response = await requestMetaGet(
      new NextRequest("http://127.0.0.1:3000/api/request-meta"),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(400);

    const payload = await response.json();
    const errorPayload = expectValidationErrorPayload(payload);
    expect(errorPayload.error.code).toBe("BAD_REQUEST");
    expect(errorPayload.error.details).toMatchObject({
      target: "headers",
      issues: [
        {
          path: ["x-integration-test"],
        },
      ],
    });
  });

  it("uses the route-level onError handler when the handler throws", async () => {
    const { GET: errorDemoGet } = await import("../../../app/api/error-demo/route");
    const response = await errorDemoGet(new NextRequest("http://127.0.0.1:3000/api/error-demo"), {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toContain("text/plain");
    await expect(response.text()).resolves.toBe("handled:expected integration failure");
  });
});
