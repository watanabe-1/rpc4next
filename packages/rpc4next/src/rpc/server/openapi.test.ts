import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { RpcTestRoute } from "../client/test";
import { createOpenApiDocument, type OpenApiOperation } from "./index";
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

function route({ pathname, method }: OpenApiOperation, name = "id"): RpcTestRoute {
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
                params: z.object({ [name]: z.string() }),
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
    const document = await createOpenApiDocument(routes, { info, operations: [post, get] });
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
    expect(document["x-coverage"].excluded).toEqual(["GET /other was not selected"]);
    expect(document["x-coverage"].incomplete).toHaveLength(2);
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
    [{ pathname: "/[[...rest]]" }, "Unsupported catch-all"],
    [{ pathname: "/missing" }, "Missing from CLI manifest"],
  ] as const)("rejects invalid operation %o", async (changes, reason) => {
    await expect(
      createOpenApiDocument([route(get)], { info, operations: [{ ...get, ...changes }] }),
    ).rejects.toThrow(reason);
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
