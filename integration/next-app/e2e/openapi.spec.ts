import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { z } from "zod";

test("Next server contracts match the HTTP wire format", async ({ request }) => {
  const document = JSON.parse(await readFile(".next/fixture.openapi.json", "utf8"));
  expect(document.openapi).toBe("3.1.0");
  const template = "/api/procedure-contract/{userId}";
  const get = document.paths[template].get;
  expect(get.parameters).toEqual([
    {
      name: "userId",
      in: "path",
      style: "simple",
      explode: false,
      required: true,
      schema: { type: "string", minLength: 1 },
    },
    {
      name: "includePosts",
      in: "query",
      style: "form",
      explode: true,
      required: false,
      schema: { type: "string", enum: ["true", "false"] },
    },
  ]);

  const path = template.replace("{userId}", encodeURIComponent("a b"));
  for (const query of ["", "?includePosts=true", "?includePosts=false"]) {
    const result = await request.get(path + query);
    expect(result.status()).toBe(200);
    expect(result.headers()["content-type"]).toContain("application/json");
    const body = await result.json();
    const schema = get.responses[result.status()].content["application/json"].schema;
    expect(z.fromJSONSchema(schema).parse(body)).toEqual(body);
    expect(body).toMatchObject({ userId: "a b", includePosts: query === "?includePosts=true" });
  }
  const invalid = await request.get(path + "?includePosts=1");
  expect(invalid.status()).toBe(400);
  expect(get.responses[invalid.status()].content).toHaveProperty("application/json");

  const post = document.paths["/api/posts"].post;
  expect(post.requestBody.required).toBe(true);
  const input = z.fromJSONSchema(post.requestBody.content["application/json"].schema);
  for (const data of [{}, { title: "" }, { title: "hello" }]) {
    const response = await request.post("/api/posts", { data });
    expect(response.status()).toBe(input.safeParse(data).success ? 201 : 400);
    expect(response.headers()["content-type"]).toContain("application/json");
    const content = post.responses[response.status()].content["application/json"];
    const body = await response.json();
    if (response.ok()) {
      expect(z.fromJSONSchema(content.schema).parse(body)).toEqual({ ok: true, title: data.title });
    } else {
      expect(z.fromJSONSchema(content.schema).parse(body)).toEqual(body);
      expect(body.error.code).toBe("BAD_REQUEST");
    }
  }
});

test("catch-all operations match nested JSON, validation errors and decoded paths", async ({
  request,
}) => {
  const document = JSON.parse(await readFile(".next/fixture.openapi.json", "utf8"));
  expect(document).not.toHaveProperty("x-coverage");
  expect(document["x-rpc4next"]).toBe(true);
  const base = "/api/openapi-items";
  for (const suffix of ["", "/a%20b/c"]) {
    const operations = document.paths[base + (suffix ? "/{parts}" : "")];
    expect(operations.delete.parameters).toHaveLength(suffix ? 1 : 0);
    for (const method of ["PUT", "PATCH"]) {
      const operation = operations[method.toLowerCase()];
      const input = z.fromJSONSchema(operation.requestBody.content["application/json"].schema);
      for (const quantity of [2, 1.5]) {
        const data = { items: [{ price: 1.25, quantity }] };
        const response = await request.fetch(base + suffix, { method, data });
        expect(response.status()).toBe(input.safeParse(data).success ? 200 : 400);
        const schema = operation.responses[response.status()].content["application/json"].schema;
        const body = await response.json();
        expect(z.fromJSONSchema(schema).parse(body)).toEqual(body);
        if (response.ok()) expect(body).toEqual(data);
      }
    }
    const removed = await request.delete(base + suffix);
    expect(removed.status()).toBe(200);
    const schema = operations.delete.responses[200].content["application/json"].schema;
    expect(z.fromJSONSchema(schema).parse(await removed.json())).toEqual({
      removed: suffix ? ["a b", "c"] : [],
    });
  }
});
