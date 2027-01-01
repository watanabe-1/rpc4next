import { type as arkType } from "arktype";
import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { convert } from "./openapi-schema";

describe("OpenAPI wire schema conversion", () => {
  it("preserves field constraints and default requiredness on each side", () => {
    const schema = z.object({
      name: z.string().min(1).default("guest"),
      role: z.enum(["reader", "writer"]).optional(),
      ok: z.literal(true),
    });
    expect(convert(schema, "input")).toMatchObject({
      type: "object",
      properties: {
        name: { type: "string", minLength: 1, default: "guest" },
        role: { type: "string", enum: ["reader", "writer"] },
        ok: { type: "boolean", const: true },
      },
      required: ["ok"],
    });
    expect(convert(schema, "output")).toMatchObject({ required: ["name", "ok"] });
  });

  it("uses ArkType converters on callable schemas and rejects validation-only Valibot", () => {
    const schema = arkType({ name: "string", "flag?": "boolean" });
    for (const direction of ["input", "output"] as const) {
      expect(convert(schema, direction)).toMatchObject({
        type: "object",
        properties: { name: { type: "string" }, flag: { type: "boolean" } },
        required: ["name"],
      });
      expect(() => convert(v.object({ name: v.string() }), direction)).toThrow(
        `Missing Standard JSON Schema ${direction} converter`,
      );
    }
  });

  it("uses the untransformed request and propagates unsupported output conversions", () => {
    const schema = z.object({ value: z.string().transform((value) => value.length) });
    expect(convert(schema, "input")).toMatchObject({ properties: { value: { type: "string" } } });
    expect(() => convert(schema, "output")).toThrow(/transform/i);
    expect(() => convert(z.object({ value: z.date() }), "output")).toThrow(/date/i);
  });

  it("rejects Zod catch inputs whose fallback accepts values outside the wire schema", () => {
    const schema = z.object({ title: z.string().catch("fallback") });
    expect(schema.parse({ title: 42 })).toEqual({ title: "fallback" });
    expect(() => convert(schema, "input")).toThrow("Unsupported input schema with catch");
    expect(() => convert(z.array(schema), "input")).toThrow(/catch/);
    expect(convert(schema, "output")).toMatchObject({ properties: { title: { type: "string" } } });
  });

  it("checks the input object before transforms", () => {
    const coerced = z.object({ flag: z.coerce.boolean() }).transform((value) => value);
    const strict = z.object({ flag: z.boolean() }).transform((value) => value);
    expect(() => convert(coerced, "input")).toThrow("Unsupported input schema with coercion");
    expect(convert(strict, "input")).toMatchObject({ properties: { flag: { type: "boolean" } } });
  });

  it("checks lazy and preprocessed fields inside transformed input objects", () => {
    for (const flag of [
      z.lazy(() => z.coerce.boolean()),
      z.preprocess((value) => value, z.coerce.boolean()),
    ]) {
      const schema = z.object({ flag }).transform((value) => value);
      expect(() => convert(schema, "input")).toThrow(/coercion/);
    }
  });

  it("rejects recursive objects without overflowing the coercion check", () => {
    const schema = z.object({
      get child() {
        return schema;
      },
    });
    expect(() => convert(schema, "input")).toThrow(/Unsupported input schema/);
  });

  it("detects coercion even when the emitted schema uses a supported scalar", () => {
    for (const value of [
      z.coerce.number(),
      z.coerce.boolean().optional(),
      z.coerce.string().default("a"),
      z.array(z.object({ id: z.lazy(() => z.coerce.number()) })),
      z.array(z.preprocess((item) => item, z.coerce.string())),
    ]) {
      expect(() => convert(z.object({ value }), "input")).toThrow(/coercion/);
    }
  });

  it("retains numeric and length bounds through nested objects and arrays", () => {
    const schema = z
      .array(
        z.object({
          product: z.object({
            id: z.number().int().min(1).max(100),
            price: z.number().gt(0).lt(100).multipleOf(0.25),
          }),
          tags: z.array(z.string().max(10)),
        }),
      )
      .min(1)
      .max(5);
    expect(convert(schema, "output")).toMatchObject({
      type: "array",
      minItems: 1,
      maxItems: 5,
      items: {
        type: "object",
        required: ["product", "tags"],
        properties: {
          product: {
            type: "object",
            properties: {
              id: { type: "integer", minimum: 1, maximum: 100 },
              price: {
                type: "number",
                exclusiveMinimum: 0,
                exclusiveMaximum: 100,
                multipleOf: 0.25,
              },
            },
          },
          tags: { type: "array", items: { type: "string", maxLength: 10 } },
        },
      },
    });
  });

  it("accepts scalar roots", () => {
    expect(convert(z.number().min(0), "input")).toMatchObject({ type: "number", minimum: 0 });
    expect(convert(z.boolean(), "output")).toMatchObject({ type: "boolean" });
    expect(convert(z.string().min(1), "input")).toMatchObject({ type: "string", minLength: 1 });
  });

  it("rejects cyclic converter output and malformed constraints", () => {
    const cycle: Record<string, unknown> = { type: "array" };
    cycle.items = cycle;
    for (const result of [
      cycle,
      { type: "array" },
      { type: "integer", const: 1.5 },
      { type: "number", multipleOf: 0 },
      { type: "number", minimum: Infinity },
      { type: "object", properties: { x: { type: "string" } }, required: ["y"] },
    ]) {
      const schema = { "~standard": { version: 1, jsonSchema: { input: () => result } } };
      expect(() => convert(schema, "input")).toThrow(/Unsupported input schema/);
    }
  });

  it("rejects unconstrained and unsupported fields without dropping keywords", () => {
    for (const value of [
      z.unknown(),
      z.array(z.unknown()),
      z.string().regex(/x/),
      z.string().nullable(),
    ]) {
      expect(() => convert(z.object({ value }), "output")).toThrow(/Unsupported output schema/);
    }
  });
});
