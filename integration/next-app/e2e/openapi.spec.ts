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
      expect(content).toEqual({});
      expect(body.error.code).toBe("BAD_REQUEST");
    }
  }
});
