type Direction = "input" | "output";
type Field = {
  type: "string" | "boolean";
  minLength?: number;
  enum?: string[];
  const?: string | boolean;
  default?: string | boolean;
};

type FlatObject = {
  type: "object";
  properties: Record<string, Field>;
  required?: string[];
  additionalProperties?: false;
};

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const only = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).every((key) => keys.includes(key));

const isField = (value: unknown): value is Field => {
  if (!record(value) || !only(value, ["type", "minLength", "enum", "const", "default"])) {
    return false;
  }
  const { type, minLength } = value;
  if (type !== "string" && type !== "boolean") return false;
  if ("const" in value && typeof value.const !== type) return false;
  if ("default" in value && typeof value.default !== type) return false;
  if (
    "minLength" in value &&
    !(
      type === "string" &&
      typeof minLength === "number" &&
      Number.isInteger(minLength) &&
      minLength >= 0
    )
  ) {
    return false;
  }

  return (
    !("enum" in value) ||
    (type === "string" &&
      Array.isArray(value.enum) &&
      value.enum.length > 0 &&
      value.enum.every((item) => typeof item === "string"))
  );
};

const isFlatObject = (value: unknown): value is FlatObject => {
  if (
    !record(value) ||
    !only(value, ["$schema", "type", "properties", "required", "additionalProperties"])
  ) {
    return false;
  }
  const { $schema, type, properties, required, additionalProperties } = value;

  return (
    type === "object" &&
    ($schema === undefined || $schema === "https://json-schema.org/draft/2020-12/schema") &&
    (additionalProperties === undefined || additionalProperties === false) &&
    record(properties) &&
    Object.keys(properties).length > 0 &&
    Object.values(properties).every(isField) &&
    (required === undefined ||
      (Array.isArray(required) &&
        new Set(required).size === required.length &&
        required.every((name) => typeof name === "string" && Object.hasOwn(properties, name))))
  );
};

// Zod 4 reports the coerced type even for input, losing the accepted wire types.
const coerces = (schema: unknown, seen = new Set<unknown>()): boolean => {
  if (!record(schema) || !record(schema.def) || seen.has(schema)) return false;
  seen.add(schema);
  const { coerce, innerType, shape, in: input } = schema.def;

  return (
    coerce === true ||
    coerces(innerType, seen) ||
    coerces(input, seen) ||
    (record(shape) && Object.values(shape).some((field) => coerces(field, seen)))
  );
};

/** Project only the supported wire subset, rejecting lossy or unconstrained schemas. */
export function convert(schema: unknown, direction: Direction): FlatObject {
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
  if (direction === "input" && standard.vendor === "zod" && coerces(schema)) {
    throw new Error("Unsupported input schema with coercion");
  }
  const result = standard.jsonSchema[direction]({ target: "draft-2020-12" });
  if (!isFlatObject(result)) {
    throw new Error(`Unsupported ${direction} schema, expected a flat string/boolean object`);
  }

  return result;
}
