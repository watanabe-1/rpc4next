import type { RpcTestRoute } from "rpc4next/client/test/generated";
import { z } from "zod";

import { getProcedureDefinition } from "../../../packages/rpc4next/src/rpc/server/procedure-definition";

const scalar = z.strictObject({
  type: z.enum(["string", "boolean"]),
  minLength: z.number().optional(),
  enum: z.array(z.string()).optional(),
  const: z.union([z.string(), z.boolean()]).optional(),
  default: z.union([z.string(), z.boolean()]).optional(),
});

const flatObject = z.strictObject({
  $schema: z.literal("https://json-schema.org/draft/2020-12/schema").optional(),
  type: z.literal("object"),
  properties: z.record(z.string(), scalar),
  required: z.array(z.string()).optional(),
  additionalProperties: z.literal(false).optional(),
});

// Zod can describe the coerced value even in input mode.
function coerces(field: unknown): boolean {
  if (field instanceof z.ZodOptional || field instanceof z.ZodDefault) {
    return coerces(field.unwrap());
  }
  if (field instanceof z.ZodPipe) {
    return coerces(field.in);
  }

  return field instanceof z.ZodType && "coerce" in field.def && field.def.coerce === true;
}

export function convert(schema: unknown, direction: "input" | "output") {
  const standard = (
    schema as
      | {
          "~standard"?: {
            version: number;
            jsonSchema?: Record<typeof direction, (options: { target: string }) => unknown>;
          };
        }
      | undefined
  )?.["~standard"];
  if (standard?.version !== 1 || typeof standard.jsonSchema?.[direction] !== "function") {
    throw new Error(`Missing Standard JSON Schema ${direction} converter`);
  }

  const result = flatObject.safeParse(standard.jsonSchema[direction]({ target: "draft-2020-12" }));
  if (
    direction === "input" &&
    schema instanceof z.ZodObject &&
    Object.values(schema.shape).some(coerces)
  ) {
    throw new Error("Unsupported input schema with coercion");
  }
  if (!result.success || !Object.keys(result.data.properties).length) {
    throw new Error(`Unsupported ${direction} schema, expected a flat string/boolean object`);
  }

  return result.data;
}

type Selection = {
  pathname: string;
  method: "GET" | "POST";
  status: 200 | 201;
  description: string;
  errors: Partial<Record<400 | 500, string>>;
};

const selection: Selection[] = [
  {
    pathname: "/api/posts",
    method: "POST",
    status: 201,
    description: "Post created",
    errors: { 400: "Invalid JSON or title" },
  },
  {
    pathname: "/api/procedure-contract/[userId]",
    method: "GET",
    status: 200,
    description: "User details",
    errors: { 400: "Invalid route parameters or query" },
  },
];

function parameters(location: "path" | "query", schema: unknown) {
  if (!schema) {
    return [];
  }
  const { properties, required } = convert(schema, "input");

  return Object.entries(properties).map(([name, field]) => {
    const isRequired = required?.includes(name) ?? false;
    if (field.type !== "string" || (location === "path" && !isRequired)) {
      throw new Error(`Unsupported ${location} parameter ${name}`);
    }

    return {
      name,
      in: location,
      required: isRequired,
      style: location === "path" ? "simple" : "form",
      explode: location === "query",
      schema: field,
    };
  });
}

export function operation(handler: unknown, selected: Selection) {
  const { pathname, method, description, status, errors } = selected;
  const definition = getProcedureDefinition(handler);
  if (!definition || definition.method !== method || definition.route?.pathname !== pathname) {
    throw new Error("Missing procedure or mismatched route binding");
  }
  const input = definition.input?.contracts ?? {};
  if (input.formData || input.cookies || input.headers || (method === "GET" && input.json)) {
    throw new Error("Unsupported input contract");
  }
  if (!definition.output?.schema) {
    throw new Error("Missing explicit .output() schema");
  }
  const path = pathname.replace(/\[([\w-]+)\]/g, "{$1}");
  const names = [...path.matchAll(/\{([\w-]+)\}/g)].map((match) => match[1]);
  const params = parameters("path", input.params);
  if (
    path.includes("[") ||
    path.includes("]") ||
    names.length !== params.length ||
    params.some(({ name }) => !names.includes(name))
  ) {
    throw new Error("Unsupported path or mismatched parameters");
  }

  const content = (schema: unknown, direction: "input" | "output") => ({
    "application/json": { schema: convert(schema, direction) },
  });
  const { summary, tags, deprecated } = definition.meta ?? {};

  return {
    path,
    method: method.toLowerCase(),
    value: {
      summary,
      tags,
      deprecated,
      parameters: [...params, ...parameters("query", input.query)],
      ...(input.json
        ? { requestBody: { required: true, content: content(input.json, "input") } }
        : {}),
      responses: {
        [status]: { description, content: content(definition.output.schema, "output") },
        ...Object.fromEntries(
          Object.entries(errors).map(([code, message]) => [
            code,
            { description: message, content: { "application/json": {} } },
          ]),
        ),
      },
    },
  };
}

export function assemble(operations: ReturnType<typeof operation>[], excluded: string[]) {
  const paths: Record<string, Record<string, ReturnType<typeof operation>["value"]>> = {};
  const incomplete = [];
  for (const { path, method, value } of operations) {
    paths[path] ??= {};
    if (paths[path][method]) {
      throw new Error(`Duplicate operation ${method.toUpperCase()} ${path}`);
    }
    paths[path][method] = value;
    incomplete.push(
      `${method.toUpperCase()} ${path} only lists declared responses. Error bodies, middleware exits and error handlers may be incomplete.`,
    );
  }

  return {
    openapi: "3.1.0",
    info: { title: "rpc4next fixture", version: "0.1.0" },
    paths,
    "x-coverage": { excluded: [...excluded].sort(), incomplete },
  };
}

export async function generateDocument(routes: readonly RpcTestRoute[], selected = selection) {
  const operations = [];
  for (const item of selected) {
    const { pathname, method } = item;
    try {
      if (pathname.includes("[...")) {
        throw new Error("Unsupported catch-all path");
      }
      const route = routes.find(
        (entry) => entry.pathname === pathname && entry.methods.includes(method),
      );
      if (!route) {
        throw new Error("Missing from CLI manifest");
      }
      const module = await route.load();
      operations.push(operation(module[method], item));
    } catch (error) {
      throw new Error(`${method} ${pathname} failed. ${String(error)}`, { cause: error });
    }
  }
  const excluded = routes.flatMap(({ pathname, methods }) =>
    methods
      .filter(
        (method) =>
          !selected.some((entry) => entry.pathname === pathname && entry.method === method),
      )
      .map((method) => `${method} ${pathname} was not selected`),
  );

  return assemble(operations, excluded);
}
