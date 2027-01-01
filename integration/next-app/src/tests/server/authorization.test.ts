import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

describe("Guarded route authorization", () => {
  it.each([
    [undefined, "invalid", "free", 400, "BAD_REQUEST", { target: "headers" }],
    [undefined, "reader", "free", 401, "UNAUTHORIZED", { reason: "missing_demo_user" }],
    ["u", "suspended", "free", 403, "FORBIDDEN", { reason: "suspended_account" }],
    ["u", "reader", "free", 402, "PLAN_REQUIRED", { reason: "plan_upgrade_required" }],
    ["u", "editor", "pro", 400, "BAD_REQUEST", { target: "query" }],
  ] as const)(
    "checks user %s, role %s and plan %s before invalid query",
    async (user, role, plan, status, code, details) => {
      const { GET } = await import("../../../app/api/procedure-guarded/[userId]/route");
      const headers = new Headers({ "x-demo-role": role, "x-demo-plan": plan });
      if (user) headers.set("x-demo-user", user);
      const response = await GET(
        new NextRequest("http://127.0.0.1:3000/api/procedure-guarded/u?includeDrafts=bad", {
          headers,
        }),
        { params: Promise.resolve({ userId: "u" }) },
      );
      expect(response.status).toBe(status);
      await expect(response.json()).resolves.toMatchObject({ error: { code, details } });
    },
  );

  it("serves a guarded procedure route when the required role is present", async () => {
    const { GET: procedureGuardedGet } =
      await import("../../../app/api/procedure-guarded/[userId]/route");
    const response = await procedureGuardedGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/procedure-guarded/procedure-user?includeDrafts=true",
        {
          headers: {
            "x-demo-user": "procedure-user",
            "x-demo-role": "editor",
            "x-trace-id": "trace-server-test",
          },
        },
      ),
      { params: Promise.resolve({ userId: "procedure-user" }) },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      userId: "procedure-user",
      includeDrafts: true,
      role: "editor",
      organizationId: "demo-org",
      plan: "pro",
      source: "procedure-guarded",
      requestId: "guarded:procedure-user",
      traceId: "trace-server-test",
    });
  });

  it("returns a typed PLAN_REQUIRED envelope from the shared plan gate", async () => {
    const { GET: procedureGuardedGet } =
      await import("../../../app/api/procedure-guarded/[userId]/route");
    const response = await procedureGuardedGet(
      new NextRequest("http://127.0.0.1:3000/api/procedure-guarded/procedure-user", {
        headers: {
          "x-demo-user": "procedure-user",
          "x-demo-plan": "free",
        },
      }),
      { params: Promise.resolve({ userId: "procedure-user" }) },
    );

    expect(response.status).toBe(402);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "PLAN_REQUIRED",
        message: "A paid demo plan is required for guarded procedures.",
        details: {
          reason: "plan_upgrade_required",
        },
      },
    });
  });

  it("returns a typed FORBIDDEN envelope from the guarded procedure route", async () => {
    const { GET: procedureGuardedGet } =
      await import("../../../app/api/procedure-guarded/[userId]/route");
    const response = await procedureGuardedGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/procedure-guarded/procedure-user?includeDrafts=true",
        {
          headers: {
            "x-demo-user": "procedure-user",
          },
        },
      ),
      { params: Promise.resolve({ userId: "procedure-user" }) },
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "FORBIDDEN",
        message: "Editor role required to include drafts.",
        details: {
          reason: "editor_only",
        },
      },
    });
  });

  it("returns a typed UNAUTHORIZED envelope from the shared guardedRouteProcedure", async () => {
    const { GET: procedureGuardedGet } =
      await import("../../../app/api/procedure-guarded/[userId]/route");
    const response = await procedureGuardedGet(
      new NextRequest(
        "http://127.0.0.1:3000/api/procedure-guarded/procedure-user?includeDrafts=true",
      ),
      { params: Promise.resolve({ userId: "procedure-user" }) },
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: "Demo user header required.",
        details: {
          reason: "missing_demo_user",
        },
      },
    });
  });

  it("returns a typed shared FORBIDDEN envelope from the guardedRouteProcedure", async () => {
    const { GET: procedureGuardedGet } =
      await import("../../../app/api/procedure-guarded/[userId]/route");
    const response = await procedureGuardedGet(
      new NextRequest("http://127.0.0.1:3000/api/procedure-guarded/procedure-user", {
        headers: {
          "x-demo-user": "procedure-user",
          "x-demo-role": "suspended",
        },
      }),
      { params: Promise.resolve({ userId: "procedure-user" }) },
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "FORBIDDEN",
        message: "Suspended demo users cannot access guarded procedures.",
        details: {
          reason: "suspended_account",
        },
      },
    });
  });
});
