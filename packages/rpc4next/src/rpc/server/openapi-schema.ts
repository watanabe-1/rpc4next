type Direction = "input" | "output";
type Scalar<T> = { enum?: T[]; const?: T; default?: T };

export type Schema =
  | ({ type: "string"; minLength?: number; maxLength?: number } & Scalar<string>)
  | ({ type: "boolean" } & Scalar<boolean>)
  | ({
      type: "number" | "integer";
      minimum?: number;
      maximum?: number;
      exclusiveMinimum?: number;
      exclusiveMaximum?: number;
      multipleOf?: number;
    } & Scalar<number>)
  | { type: "array"; items: Schema; minItems?: number; maxItems?: number }
  | {
      type: "object";
      properties: Record<string, Schema>;
      required?: string[];
      additionalProperties?: false;
    };

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const only = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).every((key) => key === "$schema" || key === "type" || keys.includes(key));

const validSize = (value: unknown) =>
  value === undefined || (typeof value === "number" && Number.isInteger(value) && value >= 0);

const scalar = (
  schema: Record<string, unknown>,
  matches: (value: unknown) => boolean,
  keys: string[] = [],
) => {
  const values = schema.enum;

  return (
    only(schema, ["const", "default", "enum", ...keys]) &&
    (!("const" in schema) || matches(schema.const)) &&
    (!("default" in schema) || matches(schema.default)) &&
    (!("enum" in schema) ||
      (Array.isArray(values) &&
        values.length > 0 &&
        new Set(values).size === values.length &&
        values.every(matches)))
  );
};

const bounds = ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf"];

// Check the ancestor chain only. Siblings can share a schema without forming a cycle.
const isSchema = (value: unknown, ancestors: unknown[] = []): value is Schema => {
  if (!record(value) || ancestors.includes(value)) return false;
  if ("$schema" in value && value.$schema !== "https://json-schema.org/draft/2020-12/schema")
    return false;

  switch (value.type) {
    case "boolean":
      return scalar(value, (item) => typeof item === "boolean");
    case "string":
      return (
        scalar(value, (item) => typeof item === "string", ["minLength", "maxLength"]) &&
        validSize(value.minLength) &&
        validSize(value.maxLength)
      );
    case "number":
    case "integer":
      return (
        scalar(value, value.type === "integer" ? Number.isInteger : Number.isFinite, bounds) &&
        bounds.every((key) => !(key in value) || Number.isFinite(value[key])) &&
        (!("multipleOf" in value) || (typeof value.multipleOf === "number" && value.multipleOf > 0))
      );
    case "array":
      return (
        only(value, ["items", "minItems", "maxItems"]) &&
        validSize(value.minItems) &&
        validSize(value.maxItems) &&
        isSchema(value.items, [...ancestors, value])
      );
    case "object": {
      const { properties, required, additionalProperties } = value;
      const parents = [...ancestors, value];

      return (
        only(value, ["properties", "required", "additionalProperties"]) &&
        (additionalProperties === undefined || additionalProperties === false) &&
        record(properties) &&
        Object.keys(properties).length > 0 &&
        Object.values(properties).every((field) => isSchema(field, parents)) &&
        (required === undefined ||
          (Array.isArray(required) &&
            new Set(required).size === required.length &&
            required.every((name) => typeof name === "string" && Object.hasOwn(properties, name))))
      );
    }
    default:
      return false;
  }
};

// Zod 4 can report narrower input types than the values accepted on the wire.
const checkZodInput = (schema: unknown, seen = new Set<unknown>()): void => {
  if (!record(schema) || !record(schema.def) || seen.has(schema)) return;
  seen.add(schema);
  const { coerce, innerType, shape, element, in: input, out, type } = schema.def;
  if (coerce === true) throw new Error("Unsupported input schema with coercion");
  if (type === "catch") throw new Error("Unsupported input schema with catch fallback");
  // Follow the same cached lazy target and preprocess side as Zod's input converter.
  if (type === "lazy" && record(schema._zod)) return checkZodInput(schema._zod.innerType, seen);
  if (type === "pipe" && record(input) && record(input.def) && input.def.type === "transform")
    return checkZodInput(out, seen);

  checkZodInput(innerType, seen);
  checkZodInput(element, seen);
  checkZodInput(input, seen);
  if (record(shape)) {
    for (const field of Object.values(shape)) checkZodInput(field, seen);
  }
};

/** Project only the supported wire subset, rejecting lossy or unconstrained schemas. */
export function convert(schema: unknown, direction: Direction): Schema {
  const standard = (
    schema as {
      "~standard"?: {
        version: number;
        vendor: string;
        jsonSchema?: Partial<Record<Direction, (options: { target: string }) => unknown>>;
      };
    } | null
  )?.["~standard"];
  if (standard?.version !== 1 || typeof standard.jsonSchema?.[direction] !== "function") {
    throw new Error(`Missing Standard JSON Schema ${direction} converter`);
  }
  if (direction === "input" && standard.vendor === "zod") checkZodInput(schema);
  const result = standard.jsonSchema[direction]({ target: "draft-2020-12" });
  if (!isSchema(result)) {
    throw new Error(
      `Unsupported ${direction} schema, expected a non-recursive JSON scalar, array or object with supported constraints`,
    );
  }

  return result;
}
