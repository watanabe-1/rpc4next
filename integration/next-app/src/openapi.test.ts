import { describe, expect, it } from "vitest";
import { z } from "zod";

import { testRoutes } from "./generated/rpc-test-manifest";
import { assemble, convert, generateDocument } from "./openapi";

describe("OpenAPI prototype", () => {
  it("uses the HTTP side of defaults and transformations", () => {
    const schema = z.object({ value: z.string().default("guest") });
    expect(convert(schema, "input").required).toBeUndefined();
    expect(convert(schema, "output").required).toEqual(["value"]);
    const transformed = z.object({ value: z.string().transform((value) => value.length) });
    expect(convert(transformed, "input").properties.value.type).toBe("string");
    expect(() => convert(transformed, "output")).toThrow(/transform/i);
  });

  it("rejects validation-only, unconstrained, coerced and non-JSON values", () => {
    const validationOnly = {
      "~standard": { version: 1, vendor: "test", validate: () => ({ value: true }) },
    };
    expect(() => convert(validationOnly, "input")).toThrow(/Missing Standard JSON Schema input/);
    expect(() => convert(z.object({ value: z.unknown() }), "output")).toThrow(/Unsupported output/);
    expect(() => convert(z.object({ value: z.coerce.number() }), "input")).toThrow(
      /Unsupported input/,
    );
    expect(() => convert(z.object({ value: z.date() }), "output")).toThrow(/date/i);
    expect(() => convert(z.object({ value: z.coerce.boolean().optional() }), "input")).toThrow(
      /coercion/,
    );
  });

  it("assembles a deterministic document and exposes coverage gaps", async () => {
    const result = await generateDocument(testRoutes);
    expect(JSON.stringify(await generateDocument([...testRoutes].reverse()))).toBe(
      JSON.stringify(result),
    );
    expect(result.paths["/api/procedure-contract/{userId}"].get).toMatchObject({
      summary: "Procedure contract route",
      tags: ["procedure-contract"],
    });
    expect(Object.keys(result.paths["/api/posts"].post.responses)).toEqual(["201", "400"]);
    expect(result["x-coverage"].excluded).toContain("GET /api/next-native was not selected");
    expect(result["x-coverage"].incomplete).toHaveLength(2);
    const post = { path: "/api/posts", method: "post", value: result.paths["/api/posts"].post };
    expect(() => assemble([post, post], [])).toThrow("Duplicate operation POST /api/posts");
  });

  it.each([
    ["/api/missing", "Missing from CLI manifest"],
    ["/api/[[...slug]]", "Unsupported catch-all path"],
    ["/api/next-native", "Missing procedure"],
    ["/api/contract-route", "Missing explicit .output()"],
    ["/api/procedure-guarded/[userId]", "Unsupported input contract"],
    ["/api/procedure-validation-branch", "Unsupported input schema"],
  ])("rejects selected %s with the operation and reason", async (pathname, reason) => {
    await expect(
      generateDocument(testRoutes, [
        { pathname, method: "GET", status: 200, description: "Example", errors: {} },
      ]),
    ).rejects.toThrow(`GET ${pathname} failed. Error: ${reason}`);
  });
});
