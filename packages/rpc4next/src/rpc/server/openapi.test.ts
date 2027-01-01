import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { RpcTestRoute } from "../client/test";
import { createOpenApiDocument, type OpenApiDiagnostics, type OpenApiOperation } from "./index";
import { attachProcedureDefinition } from "./procedure-definition";

const info = { title: "Example API", version: "1.0" };
const get: OpenApiOperation = {
  method: "GET",
  pathname: "/items/[id]",
  status: 200,
  description: "Item details",
  errors: { 404: "Item missing" },
};
const post: OpenApiOperation = {
  pathname: "/items",
  method: "POST",
  status: 202,
  description: "Item accepted",
};

function route(
  { pathname, method }: OpenApiOperation,
  name = "id",
  field: z.ZodType = z.string(),
): RpcTestRoute {
  const handler = attachProcedureDefinition(
    () => {
      throw new Error("Do not execute handlers");
    },
    {
      method,
      route: { pathname, params: {} },
      meta: { summary: "Item", tags: ["items"], deprecated: false, privateLabel: "secret" },
      input: {
        contracts:
          method === "GET"
            ? {
                params: z.object({ [name]: field }),
                query: z.object({ filter: z.string().optional() }),
              }
            : { json: z.object({ name: z.string() }) },
      },
      output: { schema: z.object({ ok: z.boolean() }) },
    },
  );

  return { pathname, methods: [method], load: async () => ({ [method]: handler }) };
}

describe("createOpenApiDocument", () => {
  it("only imports selected operations and projects declared metadata and responses", async () => {
    const load = vi.fn<RpcTestRoute["load"]>(async () => ({}));
    const routes: RpcTestRoute[] = [
      route(post),
      route(get),
      { pathname: "/other", methods: ["GET"], load },
    ];
    const onDiagnostics = vi.fn<(diagnostics: OpenApiDiagnostics) => void>();
    const document = await createOpenApiDocument(routes, {
      info,
      operations: [post, get],
      onDiagnostics,
    });
    expect(load).not.toHaveBeenCalled();
    expect(document.openapi).toBe("3.1.0");
    expect(document.info).toEqual(info);
    expect(JSON.stringify(document)).not.toContain("secret");
    expect(document.paths["/items/{id}"].get).toMatchObject({
      summary: "Item",
      tags: ["items"],
      deprecated: false,
      parameters: [
        { name: "id", in: "path", required: true, style: "simple", explode: false },
        { name: "filter", in: "query", required: false, style: "form", explode: true },
      ],
      responses: {
        200: { description: "Item details" },
        404: { description: "Item missing", content: { "application/json": {} } },
      },
    });
    expect(document.paths["/items"].post.requestBody?.required).toBe(true);
    expect(Object.keys(document.paths["/items"].post.responses)).toEqual(["202"]);
    expect(document["x-rpc4next"]).toBe(true);
    expect(document).not.toHaveProperty("x-coverage");
    expect(JSON.stringify(document)).not.toContain("/other");
    expect(onDiagnostics.mock.calls[0][0].excluded).toEqual(["GET /other was not selected"]);
    expect(onDiagnostics.mock.calls[0][0].incomplete).toHaveLength(2);
    const reversed = await createOpenApiDocument([...routes].reverse(), {
      info,
      operations: [get, post],
    });
    expect(JSON.stringify(reversed)).toBe(JSON.stringify(document));
  });

  it.each([199, 204, 205, 300, 200.5])("rejects invalid JSON status %i", async (status) => {
    await expect(
      createOpenApiDocument([route(post)], { info, operations: [{ ...post, status }] }),
    ).rejects.toThrow("POST /items failed. Error: Invalid JSON success status");
  });

  it.each([
    [{ errors: { 200: "Not an error" } }, "Invalid error status"],
    [{ errors: { 500: " " } }, "description for 500"],
    [{ description: "" }, "success description"],
    [{ pathname: "/missing" }, "Missing from CLI manifest"],
  ] as const)("rejects invalid operation %o", async (changes, reason) => {
    await expect(
      createOpenApiDocument([route(get)], { info, operations: [{ ...get, ...changes }] }),
    ).rejects.toThrow(reason);
  });

  it.each(["PUT", "PATCH", "DELETE"] as const)(
    "documents %s with a declared JSON error",
    async (method) => {
      const schema = z.object({ reason: z.string().default("missing") });
      const selected = { ...post, method, errors: { 422: { description: "Invalid", schema } } };
      const document = await createOpenApiDocument([route(selected)], {
        info,
        operations: [selected],
      });
      const operation = document.paths["/items"][method.toLowerCase()];
      expect(operation.requestBody?.required).toBe(true);
      expect(operation.responses[422]).toMatchObject({
        description: "Invalid",
        content: { "application/json": { schema: { required: ["reason"] } } },
      });
    },
  );

  it.each([false, true])("projects catch-all parameters (optional=%s)", async (optional) => {
    const selected = { ...get, pathname: optional ? "/items/[[...slug]]" : "/items/[...slug]" };
    const segments = z.array(z.string());
    const manifest = route(selected, "slug", optional ? segments.optional() : segments);
    const { paths } = await createOpenApiDocument([manifest], { info, operations: [selected] });
    expect(paths["/items/{slug}"].get.parameters[0]).toMatchObject({
      name: "slug",
      in: "path",
      required: true,
      schema: { type: "string" },
      "x-nextjs-catch-all": true,
      "x-nextjs-segments-schema": { type: "array", items: { type: "string" } },
    });
    const baseParameters = paths["/items"]?.get.parameters.map(({ name, in: location }) => ({
      name,
      in: location,
    }));
    expect(baseParameters).toEqual(optional ? [{ name: "filter", in: "query" }] : undefined);
    await expect(
      createOpenApiDocument([route(selected, "slug")], { info, operations: [selected] }),
    ).rejects.toThrow("string array for catch-all");
  });

  it("rejects duplicate operations and ambiguous templates", async () => {
    const alias = { ...get, pathname: "/items/[slug]" };
    await expect(
      createOpenApiDocument([route(get)], { info, operations: [get, get] }),
    ).rejects.toThrow("Duplicate operation");
    await expect(
      createOpenApiDocument([route(get), route(alias, "slug")], { info, operations: [get, alias] }),
    ).rejects.toThrow("Ambiguous path template");
    await expect(
      createOpenApiDocument([route(get, "slug")], { info, operations: [get] }),
    ).rejects.toThrow("mismatched parameters");
  });
});
