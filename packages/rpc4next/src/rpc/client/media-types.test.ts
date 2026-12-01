import { describe, expect, expectTypeOf, it } from "vitest";

import { createResponseHelpers } from "../server/route-context";
import type { TypedNextResponse } from "../server/types";
import type { InferRpcResponseType } from "./inference";
import type { TypedRpcResponse } from "./response-types";

describe("response media types", () => {
  it.each([
    "application/json",
    "application/json; charset=utf-8",
    "Application/Problem+JSON ; charset=UTF-8",
  ] as const)("keeps encoded %s JSON unknown", async (contentType) => {
    const response = createResponseHelpers().body('{"ok":true}', {
      headers: { "Content-Type": contentType },
    });
    expectTypeOf<Awaited<ReturnType<typeof response.json>>>().toBeUnknown();
    expectTypeOf<InferRpcResponseType<typeof response>>().toBeUnknown();
    expect(response.headers.get("content-type")).toBe(contentType);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("classifies parameters without losing unions or default JSON types", () => {
    type Payload<C extends string> = InferRpcResponseType<TypedRpcResponse<"hello", 200, C>>;
    expectTypeOf<Payload<"multipart/form-data; boundary=test">>().toEqualTypeOf<FormData>();
    expectTypeOf<
      Payload<"application/x-www-form-urlencoded; charset=UTF-8">
    >().toEqualTypeOf<FormData>();
    expectTypeOf<Payload<"application/atom+xml; charset=utf-8">>().toEqualTypeOf<"hello">();
    expectTypeOf<Payload<"application/yaml; charset=utf-8">>().toEqualTypeOf<"hello">();
    expectTypeOf<Payload<"text/plain" | "multipart/form-data; boundary=test">>().toEqualTypeOf<
      "hello" | FormData
    >();
    expectTypeOf<Payload<"application/octet-stream; note=problem+json">>().toEqualTypeOf<Blob>();
    expectTypeOf<Awaited<ReturnType<TypedNextResponse["json"]>>>().toBeUnknown();
    expectTypeOf<Awaited<ReturnType<TypedRpcResponse["json"]>>>().toBeUnknown();
    expectTypeOf<
      InferRpcResponseType<TypedRpcResponse<unknown, 204, "application/json; charset=utf-8">>
    >().toEqualTypeOf<undefined>();
    expectTypeOf<
      InferRpcResponseType<
        TypedNextResponse<string, 200, "application/json; charset=utf-8", { ok: true }>
      >
    >().toEqualTypeOf<{ ok: true }>();
    const text = createResponseHelpers().body("hello", {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
    expectTypeOf<Awaited<ReturnType<typeof text.text>>>().toEqualTypeOf<"hello">();
  });

  it("parses multipart bodies with their original boundary", async () => {
    const response = createResponseHelpers().body(
      '--test\r\nContent-Disposition: form-data; name="ok"\r\n\r\ntrue\r\n--test--\r\n',
      { headers: { "Content-Type": "multipart/form-data; boundary=test" } },
    );
    expectTypeOf<InferRpcResponseType<typeof response>>().toEqualTypeOf<FormData>();
    expect((await response.formData()).get("ok")).toBe("true");
  });
});
