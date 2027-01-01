import { Validator } from "@seriousme/openapi-schema-validator";
import { createOpenApiDocument } from "rpc4next/server";
import { describe, expect, it } from "vitest";

import { testRoutes } from "./generated/rpc-test-manifest";
import { generateDocument, options } from "./openapi";

describe("OpenAPI integration", () => {
  it("assembles a deterministic document and exposes coverage gaps", async () => {
    const result = await generateDocument();
    expect(JSON.stringify(await createOpenApiDocument([...testRoutes].reverse(), options))).toBe(
      JSON.stringify(result),
    );
    expect(result.paths["/api/procedure-contract/{userId}"].get).toMatchObject({
      summary: "Procedure contract route",
      tags: ["procedure-contract"],
    });
    expect(Object.keys(result.paths["/api/posts"].post.responses)).toEqual(["201", "400"]);
    expect(JSON.stringify(result)).not.toContain("/api/next-native");
    expect(result).not.toHaveProperty("x-coverage");
    let excludedRoutes: string[] = [];
    await createOpenApiDocument(testRoutes, {
      ...options,
      onDiagnostics({ excluded, incomplete }) {
        excludedRoutes = excluded;
        expect(incomplete).toHaveLength(8);
      },
    });
    expect(excludedRoutes).toContain("GET /api/next-native was not selected");
  });

  it("validates the serialized document against the OpenAPI specification", async () => {
    const document = JSON.parse(JSON.stringify(await generateDocument()));
    const validator = new Validator();
    const result = await validator.validate(document);
    expect(result).toMatchObject({ valid: true });
    const invalid = await validator.validate({ ...document, info: {} });
    expect(invalid.valid).toBe(false);
  });

  it.each([
    ["/api/missing", "Missing from CLI manifest"],
    ["/api/next-native", "Missing procedure"],
    ["/api/contract-route", "Missing explicit .output()"],
    ["/api/procedure-guarded/[userId]", "Unsupported input contract"],
    ["/api/procedure-validation-branch", "Unsupported input schema"],
  ])("rejects selected %s with the operation and reason", async (pathname, reason) => {
    await expect(
      createOpenApiDocument(testRoutes, {
        info: options.info,
        operations: [{ pathname, method: "GET", status: 200, description: "Example", errors: {} }],
      }),
    ).rejects.toThrow(reason);
  });
});
