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
    expect(convert(schema, "output").required).toEqual(["name", "ok"]);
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
    expect(convert(schema, "input").properties.value.type).toBe("string");
    expect(() => convert(schema, "output")).toThrow(/transform/i);
    expect(() => convert(z.object({ value: z.date() }), "output")).toThrow(/date/i);
  });

  it("detects coercion even when the emitted schema uses a supported scalar", () => {
    for (const value of [
      z.coerce.number(),
      z.coerce.boolean().optional(),
      z.coerce.string().default("a"),
    ]) {
      expect(() => convert(z.object({ value }), "input")).toThrow(/coercion/);
    }
  });

  it("rejects unconstrained, nested and unsupported fields without dropping keywords", () => {
    for (const value of [z.unknown(), z.object({ name: z.string() }), z.string().max(10)]) {
      expect(() => convert(z.object({ value }), "output")).toThrow(/Unsupported output schema/);
    }
  });
});
