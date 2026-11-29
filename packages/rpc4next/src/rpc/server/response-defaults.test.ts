import { NextRequest } from "next/server";
import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import type { InferRpcResponseType } from "../client/inference";
import type {
  DynamicPathProxyAsFunction,
  RpcEndpoint,
  RpcGeneratedPathStructure,
} from "../client/types";
import { procedure } from "./procedure";
import type { ProcedureRouteContract } from "./procedure-types";
import { createResponseHelpers } from "./route-context";
import type { TypedResponseInit } from "./types";

describe("response helper default statuses", () => {
  it.each([undefined, 418] as const)("includes 200 for optional status %s", async (status) => {
    const helpers = createResponseHelpers();
    const bound = createResponseHelpers<{ ok: boolean }>();
    const jsonInit: TypedResponseInit<418, "application/json"> = { status, headers: {} };
    const optionalJsonInit = status === undefined ? undefined : jsonInit;
    const textInit: TypedResponseInit<418, "text/plain"> = { status, headersInit: [] };
    const optionalTextInit = status === undefined ? undefined : textInit;

    const json = helpers.json({ ok: true }, status);
    const jsonObject = helpers.json({ ok: true }, jsonInit);
    const jsonOptionalObject = helpers.json({ ok: true }, optionalJsonInit);
    const boundJson = bound.json({ ok: true }, status);
    const boundObject = bound.json({ ok: true }, jsonInit);
    const boundOptionalObject = bound.json({ ok: true }, optionalJsonInit);
    const text = helpers.text("hello", status);
    const textObject = helpers.text("hello", textInit);
    const textOptionalObject = helpers.text("hello", optionalTextInit);
    const body = helpers.body("hello", status);
    const bodyObject = helpers.body("hello", textInit);
    const bodyOptionalObject = helpers.body("hello", optionalTextInit);

    expectTypeOf(json.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(jsonObject.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(jsonOptionalObject.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(boundJson.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(boundObject.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(boundOptionalObject.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(text.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(textObject.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(textOptionalObject.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(body.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(bodyObject.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(bodyOptionalObject.status).toEqualTypeOf<200 | 418>();
    expectTypeOf(json.ok).toEqualTypeOf<boolean>();
    expectTypeOf(boundJson.ok).toEqualTypeOf<boolean>();
    expectTypeOf(text.ok).toEqualTypeOf<boolean>();
    expectTypeOf(body.ok).toEqualTypeOf<boolean>();
    expectTypeOf<Awaited<ReturnType<typeof json.json>>>().toEqualTypeOf<{ ok: true }>();

    for (const response of [
      json,
      jsonObject,
      jsonOptionalObject,
      boundJson,
      boundObject,
      boundOptionalObject,
    ]) {
      expect(response.status).toBe(status ?? 200);
      expect(response.ok).toBe(status === undefined);
      await expect(response.json()).resolves.toEqual({ ok: true });
    }
    for (const response of [
      text,
      textObject,
      textOptionalObject,
      body,
      bodyObject,
      bodyOptionalObject,
    ]) {
      expect(response.status).toBe(status ?? 200);
      expect(response.ok).toBe(status === undefined);
      await expect(response.text()).resolves.toBe("hello");
    }
  });

  it.each([undefined, 302] as const)("includes 307 for optional redirect status %s", (status) => {
    const helpers = createResponseHelpers();
    const init: TypedResponseInit<302, ""> = { status, headers: {} };
    const optionalInit = status === undefined ? undefined : init;
    const numeric = helpers.redirect("http://localhost/next", status);
    const object = helpers.redirect("http://localhost/next", init);
    const optionalObject = helpers.redirect("http://localhost/next", optionalInit);

    expectTypeOf(numeric.status).toEqualTypeOf<302 | 307>();
    expectTypeOf(object.status).toEqualTypeOf<302 | 307>();
    expectTypeOf(optionalObject.status).toEqualTypeOf<302 | 307>();
    expectTypeOf(numeric.ok).toEqualTypeOf<false>();
    for (const response of [numeric, object, optionalObject]) {
      expect(response.status).toBe(status ?? 307);
      expect(response.ok).toBe(false);
      expect(response.headers.get("location")).toBe("http://localhost/next");
    }
  });

  it("keeps defaults precise with omitted statuses and explicit generics", () => {
    const helpers = createResponseHelpers();
    const bound = createResponseHelpers<{ ok: boolean }>();
    const json = helpers.json<{ ok: boolean }, 418>({ ok: true });
    const boundJson = bound.json<418>({ ok: true }, { headers: {} });
    const text = helpers.text<string, 418>("hello", undefined);
    const body = helpers.body<string, "text/plain", 418>("hello", { headersInit: [] });
    const redirect = helpers.redirect<302>("http://localhost/next", {});

    expectTypeOf(json.status).toEqualTypeOf<200>();
    expectTypeOf(boundJson.status).toEqualTypeOf<200>();
    expectTypeOf(text.status).toEqualTypeOf<200>();
    expectTypeOf(body.status).toEqualTypeOf<200>();
    expectTypeOf(redirect.status).toEqualTypeOf<307>();
    expect([json.status, boundJson.status, text.status, body.status, redirect.status]).toEqual([
      200, 200, 200, 200, 307,
    ]);
  });

  it.each([false, true])(
    "preserves defaults through a bound procedure (fail: %s)",
    async (fail) => {
      const contract = {
        pathname: "/api/optional-status",
        params: {} as Record<never, never>,
      } as ProcedureRouteContract<"/api/optional-status", Record<never, never>>;
      const { GET } = procedure
        .forRoute(contract)
        .output(z.object({ ok: z.boolean() }))
        .handle(({ request, response }) => {
          const status = request.nextUrl.searchParams.has("fail") ? (418 as const) : undefined;

          return response.json({ ok: true }, status);
        })
        .get({ onError: (_error, { response }) => response.json({ error: true }, 500) });

      type Client = DynamicPathProxyAsFunction<
        RpcGeneratedPathStructure<RpcEndpoint & { $get: typeof GET }>
      >;
      type Result = Awaited<ReturnType<Client["$get"]>>;
      expectTypeOf<Result["status"]>().toEqualTypeOf<200 | 418 | 500>();
      expectTypeOf<Result["ok"]>().toEqualTypeOf<boolean>();
      expectTypeOf<InferRpcResponseType<Client["$get"], 200>>().toEqualTypeOf<{ ok: boolean }>();

      const response = await GET(
        new NextRequest(`http://localhost/api/optional-status${fail ? "?fail" : ""}`),
        {
          params: Promise.resolve({}),
        },
      );
      expect(response.status).toBe(fail ? 418 : 200);
      expect(response.ok).toBe(!fail);
      await expect(response.json()).resolves.toEqual({ ok: true });
    },
  );
});
