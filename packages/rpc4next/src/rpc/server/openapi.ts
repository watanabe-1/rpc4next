import type { RpcTestRoute } from "../client/test";
import { convert } from "./openapi-schema";
import { getProcedureDefinition } from "./procedure-definition";

/**
 * Select one manifest operation and describe its JSON responses without changing its runtime
 * behavior.
 */
export type OpenApiOperation = {
  pathname: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  status: number;
  description: string;
  errors?: Record<number, string | { description: string; schema: unknown }>;
};

/** Coverage details for the caller. May include private route names. */
export type OpenApiDiagnostics = {
  excluded: string[];
  incomplete: string[];
};

export type OpenApiOptions = {
  info: { title: string; version: string };
  operations: readonly OpenApiOperation[];
  onDiagnostics?: (diagnostics: OpenApiDiagnostics) => void;
};

function requireText(value: string, name: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Expected a non-empty ${name}`);
  }
}

function validateSelection({ method, pathname, status, description, errors }: OpenApiOperation) {
  if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    throw new Error("Only GET, POST, PUT, PATCH and DELETE are supported");
  }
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
    requireText(
      typeof message === "string" ? message : message?.description,
      `description for ${code}`,
    );
  }
}

function parameters(
  location: "path" | "query",
  schema: unknown,
  catchAll?: { name: string; optional: boolean },
) {
  if (schema === undefined) return [];
  const converted = convert(schema, "input");
  if (converted.type !== "object") throw new Error(`Expected an object for ${location} parameters`);
  const { properties, required } = converted;

  return Object.entries(properties).map(([name, field]) => {
    const isRequired = required?.includes(name) ?? false;
    if (catchAll?.name === name) {
      if (
        field.type !== "array" ||
        field.items.type !== "string" ||
        isRequired === catchAll.optional
      ) {
        throw new Error(
          `Expected ${catchAll.optional ? "optional" : "required"} string array for catch-all parameter ${name}`,
        );
      }

      return {
        name,
        in: location,
        required: true,
        style: "simple",
        explode: false,
        schema: { type: "string" as const, minLength: 1 },
        description:
          "Slash-joined Next.js path segments. Encode each segment separately and preserve the separating slashes.",
        "x-nextjs-catch-all": true,
        "x-nextjs-segments-schema": field,
      };
    }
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

  const suffix = /\/(?:\[\.\.\.([\w-]+)\]|\[\[\.\.\.([\w-]+)\]\])$/.exec(pathname);
  const catchAll = suffix ? { name: suffix[1] ?? suffix[2], optional: !!suffix[2] } : undefined;
  const normalized =
    catchAll && suffix ? pathname.slice(0, suffix.index) + `/[${catchAll.name}]` : pathname;
  const path = normalized.replace(/\/\[([\w-]+)\](?=\/|$)/g, "/{$1}");
  const names = [...path.matchAll(/\{([\w-]+)\}/g)].map((match) => match[1]);
  const params = parameters("path", input.params, catchAll);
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
  for (const [code, error] of Object.entries(errors ?? {})) {
    responses[code] =
      typeof error === "string"
        ? { description: error, content: { "application/json": {} } }
        : { description: error.description, content: jsonContent(error.schema, "output") };
  }

  return {
    path,
    catchAll,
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
      const { path, value, catchAll } = operation(module[method], item);
      const register = (target: string, parameters: typeof value.parameters) => {
        // OpenAPI treats paths differing only by the name of a parameter as identical.
        const template = target.replace(/\{[\w-]+\}/g, "{}");
        const prior = templates.get(template);
        if (prior && prior !== target) throw new Error(`Ambiguous path template with ${prior}`);
        templates.set(template, target);
        paths[target] ??= {};
        if (paths[target][method.toLowerCase()])
          throw new Error(`Duplicate operation ${method} ${target}`);
        paths[target][method.toLowerCase()] = { ...value, parameters };
        incomplete.push(
          `${method} ${target} only lists declared responses. Error bodies, middleware exits and error handlers may be incomplete.`,
        );
      };
      register(path, value.parameters);
      if (catchAll?.optional) {
        register(
          path.slice(0, path.lastIndexOf("/")) || "/",
          value.parameters.filter((param) => param.in !== "path" || param.name !== catchAll.name),
        );
      }
    } catch (error) {
      throw new Error(`${key} failed. ${String(error)}`, { cause: error });
    }
  }

  const excluded = routes.flatMap(({ pathname, methods }) =>
    methods
      .filter((method) => !selected.has(`${method} ${pathname}`))
      .map((method) => `${method} ${pathname} was not selected`),
  );

  options.onDiagnostics?.({ excluded: excluded.sort(), incomplete });

  return {
    openapi: "3.1.0" as const,
    info: { title: info.title, version: info.version },
    paths,
    "x-rpc4next": true as const,
  };
}
