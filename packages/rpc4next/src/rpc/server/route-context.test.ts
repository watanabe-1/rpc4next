import { NextRequest, NextResponse } from "next/server";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { ContentType } from "../lib/content-type-types";
import { defineRpcErrors } from "./error";
import { createResponseHelpers, createRouteContext } from "./route-context";
import type { ValidationSchema } from "./route-types";
import type { TypedBodyResponse, TypedNextResponse, TypedResponseInit } from "./types";

const createRealNextRequest = (url: string): NextRequest => {
  return new NextRequest(url);
};

describe("createRouteContext", () => {
  const mockParams = { id: "123" };
  const mockSearchParamsObject = { q: "test" };

  it("rejects statuses outside response helper constraints", () => {
    const checkTypes = () => {
      const helpers = createResponseHelpers();
      const boundHelpers = createResponseHelpers<{ ok: boolean }>();

      // @ts-expect-error headers must respect the explicitly declared status
      helpers.json<{ ok: boolean }, 200>({ ok: true }, { headers: {}, status: 418 });
      // @ts-expect-error headersInit must respect the explicitly declared status
      helpers.json<{ ok: boolean }, 200>({ ok: true }, { headersInit: [], status: 418 });
      // @ts-expect-error omitting headers must respect the explicitly declared status
      helpers.json<{ ok: boolean }, 200>({ ok: true }, { status: 418 });

      // @ts-expect-error headers must not accept undefined HTTP status codes
      helpers.json({ ok: true }, { headers: {}, status: 700 });
      // @ts-expect-error headersInit must not accept undefined HTTP status codes
      helpers.json({ ok: true }, { headersInit: [], status: 700 });
      // @ts-expect-error omitting headers must not accept undefined HTTP status codes
      helpers.json({ ok: true }, { status: 700 });

      // @ts-expect-error redirects must reject non-redirect statuses with headers
      helpers.redirect("http://localhost/next", { headers: {}, status: 200 });
      // @ts-expect-error redirects must reject non-redirect statuses with headersInit
      helpers.redirect("http://localhost/next", { headersInit: [], status: 200 });
      // @ts-expect-error redirects must reject non-redirect statuses without headers
      helpers.redirect("http://localhost/next", { status: 200 });

      // @ts-expect-error text helpers must respect the explicitly declared status
      helpers.text<string, 200>("text", { headers: {}, status: 418 });
      // @ts-expect-error body helpers must respect the explicitly declared status
      helpers.body<string, "text/plain", 200>("body", { headers: {}, status: 418 });
      // @ts-expect-error output-bound JSON helpers must respect the explicitly declared status
      boundHelpers.json<200>({ ok: true }, { headers: {}, status: 418 });

      // @ts-expect-error the init type itself must constrain the headers branch
      const invalidInit: TypedResponseInit<200, "application/json"> = { headers: {}, status: 418 };

      return invalidInit;
    };

    expectTypeOf(checkTypes).toBeFunction();
  });

  it.each([{ headers: {} }, { headersInit: new Headers() }, {}])(
    "preserves inferred statuses with init %o",
    (init) => {
      const helpers = createResponseHelpers();
      const json = helpers.json({ ok: false }, { ...init, status: 418 });
      const text = helpers.text("created", { ...init, status: 201 });
      const body = helpers.body("body", { ...init, status: 202 });
      const redirect = helpers.redirect("http://localhost/next", { ...init, status: 302 });
      const boundJson = createResponseHelpers<{ ok: boolean }>().json(
        { ok: false },
        { ...init, status: 418 },
      );

      expectTypeOf(json.status).toEqualTypeOf<418>();
      expectTypeOf(json.ok).toEqualTypeOf<false>();
      expectTypeOf(text.status).toEqualTypeOf<201>();
      expectTypeOf(body.status).toEqualTypeOf<202>();
      expectTypeOf(redirect.status).toEqualTypeOf<302>();
      expectTypeOf(boundJson.status).toEqualTypeOf<418>();
      expectTypeOf(boundJson.ok).toEqualTypeOf<false>();
      expect([json.status, text.status, body.status, redirect.status, boundJson.status]).toEqual([
        418, 201, 202, 302, 418,
      ]);
      expect(json.ok).toBe(false);
      expect(boundJson.ok).toBe(false);
    },
  );

  it("preserves default statuses when status is omitted", () => {
    const helpers = createResponseHelpers();
    const json = helpers.json({ ok: true });
    const jsonWithHeaders = helpers.json({ ok: true }, { headers: {} });
    const jsonWithHeadersInit = helpers.json({ ok: true }, { headersInit: new Headers() });
    const redirect = helpers.redirect("http://localhost/next");
    const redirectWithHeaders = helpers.redirect("http://localhost/next", { headers: {} });
    const redirectWithHeadersInit = helpers.redirect("http://localhost/next", {
      headersInit: new Headers(),
    });

    expectTypeOf(json.status).toEqualTypeOf<200>();
    expectTypeOf(redirect.status).toEqualTypeOf<307>();
    expect([json.status, jsonWithHeaders.status, jsonWithHeadersInit.status]).toEqual([
      200, 200, 200,
    ]);
    expect([redirect.status, redirectWithHeaders.status, redirectWithHeadersInit.status]).toEqual([
      307, 307, 307,
    ]);
  });

  it.each(["Headers", "tuples"])("preserves cookies in all response helpers with %s", (format) => {
    const cookies = [
      "session=abc; Path=/; Expires=Wed, 21 Oct 2037 07:28:00 GMT; HttpOnly",
      "theme=dark; Path=/; Expires=Thu, 22 Oct 2037 07:28:00 GMT",
    ];
    const tuples: [string, string][] = [
      ["Set-Cookie", cookies[0]],
      ["set-cookie", cookies[1]],
      ["X-Custom", "value"],
      ["content-type", "application/custom"],
    ];
    const headersInit = format === "Headers" ? new Headers(tuples) : tuples;
    const helpers = createResponseHelpers();
    const responses = [
      helpers.body("body", { headersInit }),
      helpers.json({ ok: true }, { headersInit }),
      helpers.text("text", { headersInit }),
      helpers.redirect("http://localhost/next", { headersInit }),
    ];

    for (const response of responses) {
      expect(response.headers.getSetCookie()).toEqual(cookies);
      expect(response.headers.get("x-custom")).toBe("value");
    }
    expect(responses[2].headers.get("content-type")).toBe("text/plain");
    expect(new Headers(headersInit).get("content-type")).toBe("application/custom");
  });

  it("creates catalog-bound typed error responses", async () => {
    const errors = defineRpcErrors({
      PLAN_REQUIRED: { status: 402, message: "Plan required" },
    });
    const response = createResponseHelpers<unknown, typeof errors>(errors);

    const result = response.error("PLAN_REQUIRED", {
      details: { plan: "pro" as const },
    });

    expect(result.status).toBe(402);
    await expect(result.json()).resolves.toEqual({
      error: {
        code: "PLAN_REQUIRED",
        message: "Plan required",
        details: { plan: "pro" },
      },
    });
    type Result = typeof result;
    type ResultPayload = Awaited<ReturnType<Result["json"]>>;

    expectTypeOf<Result["status"]>().toEqualTypeOf<402>();
    expectTypeOf<ResultPayload["error"]["code"]>().toEqualTypeOf<"PLAN_REQUIRED">();
  });

  it("keeps default error responses when binding a partial catalog", async () => {
    const response = createResponseHelpers<unknown, { PLAN_REQUIRED: { status: 402 } }>({
      PLAN_REQUIRED: { status: 402 },
    });

    const result = response.error("BAD_REQUEST");

    expect(result.status).toBe(400);
    await expect(result.json()).resolves.toEqual({
      error: {
        code: "BAD_REQUEST",
        message: "Bad request",
      },
    });
  });

  it("should return a route context with query and params", async () => {
    const req = createRealNextRequest("http://localhost/?q=test");
    const context = createRouteContext(req, {
      params: Promise.resolve(mockParams),
    });

    const query = context.req.query();
    expect(query).toEqual(mockSearchParamsObject);

    const params = await context.req.params();
    expect(params).toEqual(mockParams);
  });

  it("should return a json response", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.json({ message: "ok" }, { status: 200 });
    expect(response instanceof NextResponse).toBe(true);
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("should return a text response", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.text("hello", { status: 200 });
    expect(response instanceof NextResponse).toBe(true);
    expect(response.headers.get("content-type")).toBe("text/plain");
  });

  it("should return a body response with custom headers", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.body("raw-body", {
      status: 201,
      headers: {
        "X-Custom-Header": "test-header",
        "Content-Type": "application/custom",
      },
    });

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(201);
    expect(response.headers.get("X-Custom-Header")).toBe("test-header");
    expect(response.headers.get("Content-Type")).toBe("application/custom");
  });

  it("should return a redirect response", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.redirect("http://localhost/next-page", 307);
    expect(response instanceof NextResponse).toBe(true);
    expect(response.headers.get("location")).toBe("http://localhost/next-page");
    expect(response.status).toBe(307);
  });

  it("should return a body response with headers", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.body("headers-body", {
      status: 201,
      headers: {
        "X-Custom-Header": "header-value",
        "Content-Type": "application/custom",
      },
    });

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(201);
    expect(response.headers.get("X-Custom-Header")).toBe("header-value");
    expect(response.headers.get("Content-Type")).toBe("application/custom");
  });

  it("should return a json response with headers", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.json(
      { ok: true },
      {
        status: 200,
        headers: {
          "X-Json-Header": "yes",
        },
      },
    );

    expect(response instanceof NextResponse).toBe(true);
    expect(response.headers.get("X-Json-Header")).toBe("yes");
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("should return a text response with headers", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.text("hello", {
      status: 200,
      headers: {
        "X-Text-Header": "true",
      },
    });

    expect(response instanceof NextResponse).toBe(true);
    expect(response.headers.get("X-Text-Header")).toBe("true");
    expect(response.headers.get("content-type")).toContain("text/plain");
  });

  it("should return a redirect response with headers", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.redirect("http://localhost/next-page", {
      status: 301,
      headers: {
        "X-Redirect-Header": "true",
      },
    });

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("http://localhost/next-page");
    expect(response.headers.get("X-Redirect-Header")).toBe("true");
  });

  it("should return a body response with headersInit", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const headers = new Headers();
    headers.append("X-From-HeadersInit", "true");

    const response = context.body("init-body", {
      status: 202,
      headersInit: headers,
    });

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(202);
    expect(response.headers.get("X-From-HeadersInit")).toBe("true");
  });

  it("should return a json response with headersInit", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const headers = new Headers();
    headers.append("X-Json-HeadersInit", "yes");

    const response = context.json(
      { ok: true },
      {
        status: 200,
        headersInit: headers,
      },
    );

    expect(response instanceof NextResponse).toBe(true);
    expect(response.headers.get("X-Json-HeadersInit")).toBe("yes");
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("should return a text response with headersInit", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const headers = new Headers();
    headers.append("X-Text-HeadersInit", "true");

    const response = context.text("hello", {
      status: 200,
      headersInit: headers,
    });

    expect(response instanceof NextResponse).toBe(true);
    expect(response.headers.get("X-Text-HeadersInit")).toBe("true");
    expect(response.headers.get("content-type")).toContain("text/plain");
  });

  it("should return a redirect response with headersInit", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const headers = new Headers();
    headers.append("X-Redirect-HeadersInit", "yes");

    const response = context.redirect("http://localhost/next-page", {
      status: 307,
      headersInit: headers,
    });

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/next-page");
    expect(response.headers.get("X-Redirect-HeadersInit")).toBe("yes");
  });

  it("should return a body response with no headers or headersInit", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.body("no-header-body");

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(200); // default
  });

  it("should return a json response with no headers or headersInit", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.json({ message: "no-header" });

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("should return a text response with no headers or headersInit", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.text("no-header-text");

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/plain");
  });

  it("should return a redirect response with no headers or headersInit", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.redirect("http://localhost/next-page");

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(307); // default redirect status
    expect(response.headers.get("Location")).toBe("http://localhost/next-page");
  });

  it("should return a body response with only status code", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.body("status-body", 201);

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(201);
  });

  it("should return a json response with only status code", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.json({ ok: true }, 202);

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(202);
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("should return a text response with only status code", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.text("status-text", 203);

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(203);
    expect(response.headers.get("content-type")).toContain("text/plain");
  });

  it("should return a redirect response with only status code", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const response = context.redirect("http://localhost/next", 308);

    expect(response instanceof NextResponse).toBe(true);
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("http://localhost/next");
  });
});

describe("createRouteContext type definitions", () => {
  type MockParams = { id: string };
  type MockQuery = { q: string };

  it("should infer params and query types correctly", async () => {
    const req = new NextRequest("http://localhost/?q=test");

    // Ensure that type inference works correctly by explicitly specifying generics
    const _context = createRouteContext<MockParams, MockQuery, ValidationSchema>(req, {
      params: Promise.resolve({ id: "123" }),
    });

    // Validate that the return type of params() is Promise<MockParams>
    type InferredParams = Awaited<ReturnType<typeof _context.req.params>>;
    type ExpectedParams = MockParams;
    expectTypeOf<InferredParams>().toEqualTypeOf<ExpectedParams>();

    // Validate that the return type of query() is MockQuery
    type InferredQuery = ReturnType<typeof _context.req.query>;
    type ExpectedQuery = MockQuery;
    expectTypeOf<InferredQuery>().toEqualTypeOf<ExpectedQuery>();
  });

  it("should infer response types correctly", () => {
    const req = new NextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    // json response
    const _jsonResponse = context.json({ message: "ok" }, { status: 200 });
    type InferredJson = typeof _jsonResponse;
    type ExpectedJson = TypedNextResponse<{ message: string }, 200, "application/json">;
    expectTypeOf<InferredJson>().toEqualTypeOf<ExpectedJson>();

    // text response
    const _textResponse = context.text("hello", { status: 200 });
    type InferredText = typeof _textResponse;
    type ExpectedText = TypedNextResponse<"hello", 200, "text/plain">;
    expectTypeOf<InferredText>().toEqualTypeOf<ExpectedText>();

    // body response
    const _bodyResponse = context.body("raw-body", {
      status: 201,
      headers: {
        "X-Custom-Header": "test-header",
        "Content-Type": "application/custom",
      },
    });
    type InferredBody = typeof _bodyResponse;
    type ExpectedBody = TypedBodyResponse<"raw-body", 201, "application/custom">;
    expectTypeOf<InferredBody>().toEqualTypeOf<ExpectedBody>();

    // redirect response
    const _redirectResponse = context.redirect("http://localhost/next-page", 307);
    type InferredRedirect = typeof _redirectResponse;
    type ExpectedRedirect = TypedNextResponse<undefined, 307, "">;
    expectTypeOf<InferredRedirect>().toEqualTypeOf<ExpectedRedirect>();
  });

  it("should infer correct response types when status is passed as a number", () => {
    const req = new NextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const _jsonResponse = context.json({ message: "ok" }, 200 as const);
    expectTypeOf(_jsonResponse).toEqualTypeOf<
      TypedNextResponse<{ message: string }, 200, "application/json">
    >();

    const _textResponse = context.text("text", 201 as const);
    expectTypeOf(_textResponse).toEqualTypeOf<TypedNextResponse<"text", 201, "text/plain">>();

    const _bodyResponse = context.body("body", 202 as const);
    expectTypeOf(_bodyResponse).toEqualTypeOf<TypedBodyResponse<"body", 202, ContentType>>();

    const _redirectResponse = context.redirect("http://localhost", 301 as const);
    expectTypeOf(_redirectResponse).toEqualTypeOf<TypedNextResponse<undefined, 301, "">>();
  });

  it("should cause a type error when both headers and headersInit are provided", () => {
    const req = createRealNextRequest("http://localhost/");
    const context = createRouteContext(req, { params: Promise.resolve({}) });

    const headers = new Headers();
    headers.append("X-Conflict", "true");

    context.body("conflict-body", {
      status: 200,
      headers: {
        "Content-Type": "text/custom",
      },
      // @ts-expect-error both headers and headersInit should not be allowed
      headersInit: headers,
    });

    context.json(
      { a: 1 },
      {
        status: 200,
        headers: {
          "X-Test": "true",
        }, // @ts-expect-error both headers and headersInit should not be allowed
        headersInit: headers,
      },
    );

    context.text("conflict-text", {
      status: 200,
      headers: {
        "X-Test": "true",
      },
      // @ts-expect-error both headers and headersInit should not be allowed
      headersInit: headers,
    });

    context.redirect("http://localhost/", {
      status: 302,
      headers: {
        "X-Test": "true",
      },
      // @ts-expect-error both headers and headersInit should not be allowed
      headersInit: headers,
    });

    // This test validates compile-time errors via @ts-expect-error; keep one runtime expect for lint/useExpect.
    expect(true).toBe(true);
  });
});
