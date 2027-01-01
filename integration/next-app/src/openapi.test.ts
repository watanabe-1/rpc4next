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
    expect(result["x-coverage"].excluded).toContain("GET /api/next-native was not selected");
    expect(result["x-coverage"].incomplete).toHaveLength(2);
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
      createOpenApiDocument(testRoutes, {
        info: options.info,
        operations: [{ pathname, method: "GET", status: 200, description: "Example", errors: {} }],
      }),
    ).rejects.toThrow(reason);
  });
});
