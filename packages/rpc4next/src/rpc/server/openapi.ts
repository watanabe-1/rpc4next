import type { RpcTestRoute } from "../client/test";
import { convert } from "./openapi-schema";
import { getProcedureDefinition } from "./procedure-definition";

/**
 * Select one manifest operation and describe its JSON responses without changing its runtime
 * behavior.
 */
export type OpenApiOperation = {
  pathname: string;
  method: "GET" | "POST";
  status: number;
  description: string;
  errors?: Record<number, string>;
};

export type OpenApiOptions = {
  info: { title: string; version: string };
  operations: readonly OpenApiOperation[];
};

function requireText(value: string, name: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Expected a non-empty ${name}`);
  }
}

function validateSelection({ method, pathname, status, description, errors }: OpenApiOperation) {
  if (method !== "GET" && method !== "POST") {
    throw new Error("Only GET and POST are supported");
  }
  if (pathname.includes("[...")) throw new Error("Unsupported catch-all path");
  if (!pathname.startsWith("/") || /[{}?#]/.test(pathname)) {
    throw new Error("Expected a Next.js route pathname");
  }
  if (
    !Number.isInteger(status) ||
    status < 200 ||
    status >= 300 ||
    status === 204 ||
    status === 205
  ) {
    throw new Error(`Invalid JSON success status ${status}`);
  }
  requireText(description, "success description");
  if (errors !== undefined && (!errors || typeof errors !== "object" || Array.isArray(errors))) {
    throw new Error("Expected a map of error status codes to descriptions");
  }
  for (const [code, message] of Object.entries(errors ?? {})) {
    if (!/^[45]\d\d$/.test(code)) throw new Error(`Invalid error status ${code}`);
    requireText(message, `description for ${code}`);
  }
}

function parameters(location: "path" | "query", schema: unknown) {
  if (schema === undefined) return [];
  const { properties, required } = convert(schema, "input");

  return Object.entries(properties).map(([name, field]) => {
    const isRequired = required?.includes(name) ?? false;
    if (!name || field.type !== "string" || (location === "path" && !isRequired)) {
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

function jsonContent(schema: unknown, direction: "input" | "output") {
  return { "application/json": { schema: convert(schema, direction) } };
}

function operation(handler: unknown, selected: OpenApiOperation) {
  const { pathname, method, description, status, errors } = selected;
  const definition = typeof handler === "function" ? getProcedureDefinition(handler) : undefined;
  if (!definition || definition.method !== method || definition.route?.pathname !== pathname) {
    throw new Error("Missing procedure or mismatched route binding");
  }
  const input = definition.input?.contracts ?? {};
  if (input.formData || input.cookies || input.headers || (method === "GET" && input.json)) {
    throw new Error("Unsupported input contract");
  }
  if (!definition.output?.schema) throw new Error("Missing explicit .output() schema");

  const path = pathname.replace(/\/\[([\w-]+)\](?=\/|$)/g, "/{$1}");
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
  const { summary, tags, deprecated } = definition.meta ?? {};
  const operationParameters = [...params, ...parameters("query", input.query)];
  const requestBody = input.json
    ? { required: true, content: jsonContent(input.json, "input") }
    : undefined;
  const responses: Record<
    string,
    {
      description: string;
      content: { "application/json": { schema?: ReturnType<typeof convert> } };
    }
  > = {
    [status]: { description, content: jsonContent(definition.output.schema, "output") },
  };
  for (const [code, message] of Object.entries(errors ?? {})) {
    responses[code] = { description: message, content: { "application/json": {} } };
  }

  return {
    path,
    value: {
      summary,
      tags,
      deprecated,
      parameters: operationParameters,
      ...(requestBody ? { requestBody } : {}),
      responses,
    },
  };
}

/**
 * Load explicitly selected procedure contracts from the generated route manifest without running
 * handlers.
 */
export async function createOpenApiDocument(
  routes: readonly RpcTestRoute[],
  options: OpenApiOptions,
) {
  const { info, operations } = options;
  requireText(info?.title, "API title");
  requireText(info?.version, "API version");
  if (!operations?.length) throw new Error("Select at least one OpenAPI operation");

  const paths: Record<string, Record<string, ReturnType<typeof operation>["value"]>> = {};
  const templates = new Map<string, string>();
  const selected = new Set<string>();
  const incomplete: string[] = [];
  const ordered = [...operations].sort((left, right) => {
    const a = `${left.pathname} ${left.method}`;
    const b = `${right.pathname} ${right.method}`;

    return a < b ? -1 : a > b ? 1 : 0;
  });
  for (const item of ordered) {
    const { pathname, method } = item;
    const key = `${method} ${pathname}`;
    try {
      validateSelection(item);
      if (selected.has(key)) throw new Error(`Duplicate operation ${key}`);
      selected.add(key);
      const route = routes.find(
        (entry) => entry.pathname === pathname && entry.methods.includes(method),
      );
      if (!route) throw new Error("Missing from CLI manifest");
      const module = await route.load();
      const { path, value } = operation(module[method], item);
      // OpenAPI treats paths differing only by the name of a parameter as identical.
      const template = path.replace(/\{[\w-]+\}/g, "{}");
      const prior = templates.get(template);
      if (prior && prior !== path) throw new Error(`Ambiguous path template with ${prior}`);
      templates.set(template, path);
      paths[path] ??= {};
      paths[path][method.toLowerCase()] = value;
      incomplete.push(
        `${method} ${path} only lists declared responses. Error bodies, middleware exits and error handlers may be incomplete.`,
      );
    } catch (error) {
      throw new Error(`${key} failed. ${String(error)}`, { cause: error });
    }
  }

  const excluded = routes.flatMap(({ pathname, methods }) =>
    methods
      .filter((method) => !selected.has(`${method} ${pathname}`))
      .map((method) => `${method} ${pathname} was not selected`),
  );

  return {
    openapi: "3.1.0" as const,
    info: { title: info.title, version: info.version },
    paths,
    "x-coverage": { excluded: excluded.sort(), incomplete },
  };
}
