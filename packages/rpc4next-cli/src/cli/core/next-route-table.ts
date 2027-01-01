import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseSync, visitorKeys } from "oxc-parser";
import type { Node, TSType } from "oxc-parser";

import { loadCliConfig } from "../config.js";
import { compareStrings } from "./compare-strings.js";

export interface NextRouteEntry {
  pathname: string;
  paramsType: string;
  sources: { fullPath: string; kind: "page" | "handler" }[];
}

export const metadataRevision = (baseDir: string, requireComplete = false) => {
  const directory = nextTypesDirectory(baseDir);
  const files = ["routes.d.ts", "validator.ts", "root-params.d.ts"].map((name) =>
    path.join(directory, name),
  );
  const stats = files.map((file) => fs.statSync(file, { bigint: true, throwIfNoEntry: false }));
  const missing = files.filter((_, index) => !stats[index] && (requireComplete || index < 2));
  if (missing.length) {
    fail(
      `Waiting for complete Next.js type generation. Missing ${missing.join(", ")}. Run next typegen in the target project.`,
    );
  }
  if (
    stats[2] &&
    !(stats[0]!.mtimeNs <= stats[1]!.mtimeNs && stats[1]!.mtimeNs <= stats[2].mtimeNs)
  )
    fail(
      "Cannot establish completed Next.js metadata update; run next typegen and use a filesystem with distinct write timestamps.",
    );

  return {
    key: JSON.stringify([
      directory,
      ...stats.map((stat) =>
        stat ? [String(stat.mtimeNs), String(stat.ctimeNs), String(stat.size)] : null,
      ),
    ]),
    completedAt: stats[2]?.mtimeNs ?? 0n,
  };
};

function fail(message: string): never {
  throw new Error(`Next.js route types: ${message}`);
}

const parse = (file: string) => {
  if (!fs.existsSync(file)) fail(`Missing ${file}. Run next typegen in the target project.`);
  const source = fs.readFileSync(file, "utf8");
  const result = parseSync(file, source, { sourceType: "module" });
  if (result.errors.length)
    fail(`Cannot parse ${file}: ${result.errors.map((e) => e.message).join("; ")}`);

  return { source, program: result.program };
};

const walk = (node: Node, visit: (node: Node) => void): void => {
  visit(node);
  const record = node as unknown as Record<string, unknown>;
  for (const key of visitorKeys[node.type] ?? []) {
    const child = record[key];
    if (Array.isArray(child)) {
      for (const item of child) if (item) walk(item as Node, visit);
    } else if (child) walk(child as Node, visit);
  }
};

const findProject = (baseDir: string): string => {
  let current = path.resolve(baseDir);
  while (!fs.existsSync(path.join(current, "package.json"))) {
    const parent = path.dirname(current);
    if (parent === current) fail(`Cannot find package.json above ${baseDir}.`);
    current = parent;
  }

  return current;
};

export const nextTypesDirectory = (baseDir: string): string => {
  const project = findProject(baseDir);
  const config = loadCliConfig();
  if (config.nextTypesDir) return path.resolve(config.nextTypesDir);
  const envFile = path.join(project, "next-env.d.ts");
  const { program } = parse(envFile);
  const candidates = program.body.flatMap((statement) =>
    statement.type === "ImportDeclaration" &&
    path.posix.basename(statement.source.value.replaceAll("\\", "/")) === "routes.d.ts"
      ? [path.dirname(path.resolve(project, statement.source.value))]
      : [],
  );
  if (candidates.length !== 1)
    fail(
      `Expected one routes.d.ts import in ${envFile}; run next typegen or configure nextTypesDir.`,
    );

  return candidates[0]!;
};

const unionStrings = (type: TSType, context: string): string[] => {
  if (type.type === "TSNeverKeyword") return [];
  if (type.type === "TSUnionType")
    return type.types.flatMap((member) => unionStrings(member, context));
  if (
    type.type === "TSLiteralType" &&
    type.literal.type === "Literal" &&
    typeof type.literal.value === "string"
  )
    return [type.literal.value];

  return fail(`Unsupported ${context}; expected string literals or never.`);
};

const resolveSource = (specifier: string, validator: string): string => {
  if (!specifier.startsWith(".")) fail(`Unsupported source mapping ${specifier}.`);
  const imported = path.resolve(path.dirname(validator), specifier);
  const candidates = imported.endsWith(".js")
    ? [`${imported.slice(0, -3)}.ts`, `${imported.slice(0, -3)}.tsx`, imported]
    : [imported];
  const matches = candidates.filter(
    (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
  );
  if (matches.length !== 1)
    fail(`Source mapping ${specifier} resolves to ${matches.length} files.`);
  if (!/\.tsx?$/.test(matches[0]!))
    fail(`Unsupported source ${matches[0]}; TypeScript sources are required.`);

  return matches[0]!;
};

export const readNextRouteTable = (baseDir: string): NextRouteEntry[] => {
  const project = findProject(baseDir);
  const require = createRequire(path.join(project, "package.json"));
  const version: unknown = JSON.parse(
    fs.readFileSync(require.resolve("next/package.json"), "utf8"),
  ).version;
  const parsedVersion =
    typeof version === "string"
      ? /^16\.(0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(version)
      : null;
  if (!parsedVersion || parsedVersion[0] !== version || Number(parsedVersion[1]) < 3)
    fail(`Unsupported Next.js version ${String(version)}; supported: ^16.3.0.`);
  const typesDir = nextTypesDirectory(baseDir);
  const revision = metadataRevision(baseDir);
  const routesFile = path.join(typesDir, "routes.d.ts");
  const validatorFile = path.join(typesDir, "validator.ts");
  const routes = parse(routesFile);
  const validator = parse(validatorFile);
  const unions = new Map<string, Set<string>>();
  const params = new Map<string, string>();
  for (const statement of routes.program.body) {
    const declaration =
      statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
    if (
      declaration?.type === "TSTypeAliasDeclaration" &&
      ["AppRoutes", "AppRouteHandlerRoutes"].includes(declaration.id.name)
    ) {
      if (unions.has(declaration.id.name)) fail(`Duplicate ${declaration.id.name}.`);
      unions.set(
        declaration.id.name,
        new Set(unionStrings(declaration.typeAnnotation, declaration.id.name)),
      );
    }
    if (declaration?.type === "TSInterfaceDeclaration" && declaration.id.name === "ParamMap") {
      for (const property of declaration.body.body) {
        if (
          property.type !== "TSPropertySignature" ||
          property.computed ||
          property.key.type !== "Literal" ||
          typeof property.key.value !== "string" ||
          property.typeAnnotation?.typeAnnotation.type !== "TSTypeLiteral"
        )
          fail(`Unsupported ParamMap property in ${routesFile}.`);
        const annotation = property.typeAnnotation.typeAnnotation;
        if (params.has(property.key.value)) fail(`Duplicate ParamMap entry ${property.key.value}.`);
        params.set(property.key.value, routes.source.slice(annotation.start, annotation.end));
      }
    }
  }
  const pages = unions.get("AppRoutes");
  // Next omits the handler union entirely when the app has no Route Handlers.
  const handlers = unions.get("AppRouteHandlerRoutes") ?? new Set<string>();
  if (!pages) fail(`Missing AppRoutes in ${routesFile}.`);
  const table = new Map<string, NextRouteEntry>();
  for (const pathname of new Set([...pages, ...handlers])) {
    const paramsType = params.get(pathname);
    if (paramsType === undefined) fail(`Missing ParamMap entry for ${pathname}.`);
    table.set(pathname, { pathname, paramsType, sources: [] });
  }
  for (const statement of validator.program.body) {
    if (statement.type !== "BlockStatement") continue;
    const mappings: { pathname: string; kind: "page" | "handler" }[] = [];
    const imports = new Set<string>();
    walk(statement, (node) => {
      if (node.type === "TSImportType") imports.add(node.source.value);
      if (node.type !== "TSTypeReference" || node.typeName.type !== "Identifier") return;
      const name = node.typeName.name;
      if (name !== "AppPageConfig" && name !== "RouteHandlerConfig") return;
      const args = node.typeArguments?.params;
      if (!args || args.length !== 1) fail(`Missing route argument for ${name}.`);
      const names = unionStrings(args[0]!, name);
      if (names.length !== 1) fail(`Expected one route argument for ${name}.`);
      mappings.push({ pathname: names[0]!, kind: name === "AppPageConfig" ? "page" : "handler" });
    });
    if (!mappings.length) continue;
    if (mappings.length !== 1 || imports.size !== 1)
      fail(`Ambiguous validation block in ${validatorFile}.`);
    const mapping = mappings[0]!;
    if (!(mapping.kind === "page" ? pages : handlers).has(mapping.pathname))
      fail(`Validator URL ${mapping.pathname} is absent from its route union.`);
    const fullPath = resolveSource([...imports][0]!, validatorFile);
    const entry = table.get(mapping.pathname)!;
    if (!entry.sources.some((s) => s.kind === mapping.kind && s.fullPath === fullPath))
      entry.sources.push({ fullPath, kind: mapping.kind });
  }
  for (const entry of table.values()) {
    for (const kind of ["page", "handler"] as const) {
      if (
        (kind === "page" ? pages : handlers).has(entry.pathname) &&
        !entry.sources.some((s) => s.kind === kind)
      )
        fail(
          `Missing ${kind} mapping for ${entry.pathname}; run next typegen. JavaScript and metadata-only sources are unsupported.`,
        );
    }
    entry.sources.sort(
      (a, b) => compareStrings(a.fullPath, b.fullPath) || compareStrings(a.kind, b.kind),
    );
  }
  if (
    routes.source !== fs.readFileSync(routesFile, "utf8") ||
    validator.source !== fs.readFileSync(validatorFile, "utf8") ||
    typesDir !== nextTypesDirectory(baseDir) ||
    revision.key !== metadataRevision(baseDir).key
  )
    fail("Metadata changed during reading; wait for Next.js to finish updating.");

  return [...table.values()].sort((a, b) => compareStrings(a.pathname, b.pathname));
};
