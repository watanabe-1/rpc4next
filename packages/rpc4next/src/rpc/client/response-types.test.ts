import { NextResponse } from "next/server";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { ContentType } from "../lib/content-type-types";
import { createResponseHelpers } from "../server/route-context";
import type { TypedNextResponse } from "../server/types";
import {
  createRpcClient,
  type ErrorResponsePayload,
  type InferRpcErrorCode,
  type InferRpcResponseType,
  type SuccessfulResponsePayload,
  type TypedRpcResponse,
} from "./index";
import type { RpcEndpoint, RpcGeneratedPathStructure } from "./types";

type Paths<THandler> = RpcGeneratedPathStructure<{ api: RpcEndpoint & { $get: THandler } }>;
type ClientResponse<THandler> = Awaited<
  ReturnType<ReturnType<typeof createRpcClient<Paths<THandler>>>["api"]["$get"]>
>;

const helpers = createResponseHelpers();

describe("fetch response types", () => {
  it("preserves native transport responses and keeps cookies on the server", async () => {
    const GET = () => {
      const response = helpers.json({ ok: true }, 201);
      response.cookies.set("session", "test-value");
      expect(response.cookies.get("session")?.value).toBe("test-value");

      return Object.assign(response, { serverOnly: true });
    };
    const serverResponse = GET();
    const nativeResponse = new Response(serverResponse.body, {
      status: serverResponse.status,
      headers: serverResponse.headers,
    });
    const client = createRpcClient<Paths<typeof GET>>("https://rpc4next.test", {
      fetch: async () => nativeResponse,
    });
    const response = await client.api.$get();

    expectTypeOf(response).toEqualTypeOf<TypedRpcResponse<{ ok: true }, 201, "application/json">>();
    expectTypeOf(response).toExtend<Response>();
    expectTypeOf(response.status).toEqualTypeOf<201>();
    expectTypeOf(response.ok).toEqualTypeOf<true>();
    expectTypeOf<(typeof response)["arrayBuffer"]>().toEqualTypeOf<Response["arrayBuffer"]>();
    expectTypeOf<ReturnType<typeof response.clone>>().toEqualTypeOf<Response>();
    const checkClientApis = (result: typeof response) => {
      // @ts-expect-error fetch responses do not expose server Cookie APIs
      result.cookies.get("session");
      // @ts-expect-error fetch responses cannot mutate server cookies
      result.cookies.set("session", "new-value");
      // @ts-expect-error custom server response properties do not cross the transport
      void result.serverOnly;
    };
    void checkClientApis;

    expect(response).toBe(nativeResponse);
    expect("cookies" in response).toBe(false);
    expect(response.headers.get("set-cookie")).toContain("session=test-value");
    expect(await response.clone().json()).toEqual({ ok: true });
    expect(await response.json()).toEqual({ ok: true });
  });

  it("also removes server APIs from native NextResponse and untyped Response handlers", () => {
    const native = () => NextResponse.json({ ok: true });
    const untyped = () => Response.json({ ok: true });
    expectTypeOf<ClientResponse<typeof native>>().toExtend<Response>();
    expectTypeOf<Extract<"cookies", keyof ClientResponse<typeof native>>>().toBeNever();
    expectTypeOf<Extract<"cookies", keyof ClientResponse<typeof untyped>>>().toBeNever();
    expectTypeOf<Awaited<ReturnType<ClientResponse<typeof native>["json"]>>>().toEqualTypeOf<{
      ok: boolean;
    }>();
    expectTypeOf<Awaited<ReturnType<ClientResponse<typeof untyped>["json"]>>>().toBeUnknown();
  });

  it("preserves status unions, narrowing, and success and error inference", () => {
    const GET = (success: boolean) =>
      success ? helpers.json({ ok: true }, 201) : helpers.error("NOT_FOUND");
    type Method = ReturnType<typeof createRpcClient<Paths<typeof GET>>>["api"]["$get"];
    type Result = ClientResponse<typeof GET>;
    expectTypeOf<Result["status"]>().toEqualTypeOf<201 | 404>();
    expectTypeOf<InferRpcResponseType<Method>>().toEqualTypeOf<{ ok: true }>();
    expectTypeOf<InferRpcResponseType<Method, 201, "response">>().toEqualTypeOf<
      TypedRpcResponse<{ ok: true }, 201, "application/json">
    >();
    expectTypeOf<InferRpcErrorCode<Method>>().toEqualTypeOf<"NOT_FOUND">();
    expectTypeOf<InferRpcResponseType<Method, "error">>().toEqualTypeOf<
      ErrorResponsePayload<Result>
    >();
    const checkNarrowing = (response: Result) => {
      if (response.ok) {
        expectTypeOf(response.status).toEqualTypeOf<201>();
        expectTypeOf<Awaited<ReturnType<typeof response.json>>>().toEqualTypeOf<{ ok: true }>();
      } else {
        expectTypeOf(response.status).toEqualTypeOf<404>();
      }
      if (response.status === 201) {
        expectTypeOf(response.ok).toEqualTypeOf<true>();
        expectTypeOf<Awaited<ReturnType<typeof response.json>>>().toEqualTypeOf<{ ok: true }>();
      }
    };
    void checkNarrowing;
  });

  it("keeps content-type metadata for parsed non-JSON and bodyless payloads", () => {
    type Payload<TData, TContentType extends ContentType> = SuccessfulResponsePayload<
      TypedRpcResponse<TData, 200, TContentType>
    >;
    expectTypeOf<Payload<{ ok: true }, "application/problem+json">>().toEqualTypeOf<{ ok: true }>();
    expectTypeOf<Payload<"hello", "text/plain">>().toEqualTypeOf<"hello">();
    expectTypeOf<Payload<"id,name", "text/csv">>().toEqualTypeOf<"id,name">();
    expectTypeOf<Payload<"<ok/>", "application/xml">>().toEqualTypeOf<"<ok/>">();
    expectTypeOf<Payload<"ok: true", "application/yaml">>().toEqualTypeOf<"ok: true">();
    expectTypeOf<Payload<unknown, "multipart/form-data">>().toEqualTypeOf<FormData>();
    expectTypeOf<Payload<Uint8Array, "application/octet-stream">>().toEqualTypeOf<Blob>();
    expectTypeOf<
      SuccessfulResponsePayload<TypedRpcResponse<unknown, 204, "application/json">>
    >().toEqualTypeOf<undefined>();
  });

  it("distinguishes wire data from parsed JSON through server and client inference", () => {
    type ServerResponse = TypedNextResponse<string, 200, "application/json", { value: string }>;
    type Result = ClientResponse<() => ServerResponse>;
    expectTypeOf<Awaited<ReturnType<Result["json"]>>>().toEqualTypeOf<{ value: string }>();
    expectTypeOf<InferRpcResponseType<Result>>().toEqualTypeOf<{ value: string }>();
    expectTypeOf<InferRpcResponseType<ServerResponse>>().toEqualTypeOf<{ value: string }>();

    const GET = () =>
      helpers.body('{"ok":true}', { headers: { "Content-Type": "application/json" } });
    type RawResult = ClientResponse<typeof GET>;
    expectTypeOf<Awaited<ReturnType<RawResult["json"]>>>().toBeUnknown();
    expectTypeOf<InferRpcResponseType<RawResult>>().toBeUnknown();
    expectTypeOf<RawResult["status"]>().toEqualTypeOf<200>();
  });

  it("preserves three-parameter annotations for raw non-JSON responses", async () => {
    const plain = helpers.body("hello", { headers: { "Content-Type": "text/plain" } });
    const csv = helpers.body("id,name", { headers: { "Content-Type": "text/csv" } });
    const annotatedPlain: TypedNextResponse<"hello", 200, "text/plain"> = plain;
    const annotatedCsv: TypedNextResponse<string, 200, "text/csv"> = csv;
    const plainClient = createRpcClient<Paths<() => typeof plain>>("https://rpc4next.test", {
      fetch: async () => new Response(annotatedPlain.body, annotatedPlain),
    });
    const csvClient = createRpcClient<Paths<() => typeof csv>>("https://rpc4next.test", {
      fetch: async () => new Response(annotatedCsv.body, annotatedCsv),
    });
    const clientPlain: TypedRpcResponse<"hello", 200, "text/plain"> = await plainClient.api.$get();
    const clientCsv: TypedRpcResponse<string, 200, "text/csv"> = await csvClient.api.$get();
    expectTypeOf<InferRpcResponseType<typeof plainClient.api.$get>>().toEqualTypeOf<"hello">();
    expectTypeOf<InferRpcResponseType<typeof csvClient.api.$get>>().toEqualTypeOf<"id,name">();
    expect(await clientPlain.text()).toBe("hello");
    expect(await clientCsv.text()).toBe("id,name");
  });
});
