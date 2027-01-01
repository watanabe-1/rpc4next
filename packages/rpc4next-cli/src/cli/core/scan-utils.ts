import fs from "node:fs";
import { parseSync } from "oxc-parser";
import type { BindingPattern, BindingRestElement, Statement } from "oxc-parser";
import { HTTP_METHODS_EXCLUDE_OPTIONS } from "rpc4next-shared";
import type { HttpMethod } from "rpc4next-shared";

import { createImportAlias } from "./alias.js";
import type { ImportAliasName } from "./alias.js";
import { QUERY_TYPES, TYPE_KEY_QUERY, TYPE_PAGE_ROUTE_MARKER } from "./constants.js";
import { createRelativeImportPath } from "./path-utils.js";
import {
  createDefaultImport,
  createImport,
  createObjectType,
  createRecodeType,
} from "./type-utils.js";

type ScanDefinition<T extends ImportAliasName> = {
  importName: string;
  importPath: string;
  importStatement: string;
  type: string;
  exportName: T;
};

type QueryScanDefinition = ScanDefinition<(typeof QUERY_TYPES)[number] | "Page">;
type PageScanDefinition = ScanDefinition<"Page">;

const buildDefinition = <T extends ImportAliasName>(
  relativeImportPath: string,
  exportName: T,
  typeCallBack: (type: T, importAlias: string) => string,
) => {
  const importAlias = createImportAlias(relativeImportPath, exportName);

  return {
    importName: importAlias,
    importPath: relativeImportPath,
    importStatement:
      exportName === "Page"
        ? createDefaultImport(relativeImportPath, importAlias)
        : createImport(exportName, relativeImportPath, importAlias),
    type: typeCallBack(exportName, importAlias),
    exportName,
  };
};

const isPageFile = (inputFile: string) => /[/\\]page\.tsx$/.test(inputFile);

const collectBindingNames = (binding: BindingPattern | BindingRestElement, names: Set<string>) => {
  switch (binding.type) {
    case "Identifier":
      names.add(binding.name);
      break;
    case "ObjectPattern":
      for (const property of binding.properties) {
        collectBindingNames(
          property.type === "RestElement" ? property.argument : property.value,
          names,
        );
      }
      break;
    case "ArrayPattern":
      for (const element of binding.elements) {
        if (element) collectBindingNames(element, names);
      }
      break;
    case "AssignmentPattern":
      collectBindingNames(binding.left, names);
      break;
    case "RestElement":
      collectBindingNames(binding.argument, names);
      break;
  }
};

const collectDeclarationNames = (declaration: Statement, names: Set<string>) => {
  if ("declare" in declaration && declaration.declare) return;

  if (declaration.type === "VariableDeclaration") {
    for (const { id } of declaration.declarations) collectBindingNames(id, names);
  } else if (
    declaration.type === "FunctionDeclaration" ||
    declaration.type === "ClassDeclaration" ||
    declaration.type === "TSEnumDeclaration"
  ) {
    if (declaration.id) names.add(declaration.id.name);
  }
};

// Export lists may precede their declarations. Resolve both namespaces first.
const collectLocalBindings = (statements: Statement[]) => {
  const types = new Set<string>();
  const values = new Set<string>();

  for (const statement of statements) {
    if (statement.type === "ImportDeclaration") {
      for (const specifier of statement.specifiers) {
        types.add(specifier.local.name);
        if (
          statement.importKind !== "type" &&
          (specifier.type !== "ImportSpecifier" || specifier.importKind !== "type")
        ) {
          values.add(specifier.local.name);
        }
      }
      continue;
    }

    if (statement.type === "ExportDefaultDeclaration") {
      const declaration = statement.declaration;
      if (declaration.type === "FunctionDeclaration" || declaration.type === "ClassDeclaration") {
        collectDeclarationNames(declaration, values);
      }
      continue;
    }

    const declaration =
      statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
    if (!declaration) continue;
    if (
      declaration.type === "TSTypeAliasDeclaration" ||
      declaration.type === "TSInterfaceDeclaration"
    ) {
      types.add(declaration.id.name);
    } else {
      collectDeclarationNames(declaration, values);
    }
  }

  return { types, values };
};

const findEndpointExports = (statements: Statement[]) => {
  const locals = collectLocalBindings(statements);
  const types = new Set<string>();
  const values = new Set<string>();
  const wildcardExports: string[] = [];
  let contextParams = false;

  for (const statement of statements) {
    if (
      statement.type === "ExportAllDeclaration" &&
      statement.exportKind !== "type" &&
      !statement.exported
    ) {
      wildcardExports.push(statement.source.value);
    }
    if (statement.type !== "ExportNamedDeclaration") continue;
    const { declaration } = statement;
    if (
      declaration?.type === "TSTypeAliasDeclaration" ||
      declaration?.type === "TSInterfaceDeclaration"
    ) {
      types.add(declaration.id.name);
      // Context params must be declared directly in the source module.
      if (declaration.id.name === "RpcContextParams") contextParams = true;
    } else if (declaration && statement.exportKind !== "type") {
      collectDeclarationNames(declaration, values);
    }

    for (const specifier of statement.specifiers) {
      if (specifier.type !== "ExportSpecifier") continue;
      const local =
        specifier.local.type === "Identifier" ? specifier.local.name : specifier.local.value;
      const exported =
        specifier.exported.type === "Identifier"
          ? specifier.exported.name
          : specifier.exported.value;
      if (statement.source || locals.types.has(local)) types.add(exported);
      if (
        statement.exportKind !== "type" &&
        specifier.exportKind !== "type" &&
        (statement.source || locals.values.has(local))
      ) {
        values.add(exported);
      }
    }
  }

  return {
    queryExport: QUERY_TYPES.find((type) => types.has(type)),
    routeExports: values,
    contextParams,
    wildcardExports,
  };
};

export const scanEndpointFile = (
  outputFile: string,
  inputFile: string,
  kind?: "page" | "handler",
) => scanEndpointSource(outputFile, inputFile, fs.readFileSync(inputFile, "utf8"), kind);

export const scanEndpointSource = (
  outputFile: string,
  inputFile: string,
  fileContents: string,
  kind?: "page" | "handler",
): {
  page?: PageScanDefinition;
  query?: QueryScanDefinition;
  routes: ScanDefinition<HttpMethod>[];
  wildcardExports: string[];
  contextParams?: true;
} => {
  const result = parseSync(inputFile, fileContents, { sourceType: "module" });
  if (result.errors.length) {
    throw new SyntaxError(
      `Failed to parse ${inputFile}: ${result.errors.map((error) => error.message).join("; ")}`,
    );
  }
  const { queryExport, routeExports, contextParams, wildcardExports } = findEndpointExports(
    result.program.body,
  );
  const pageFile = kind ? kind === "page" : isPageFile(inputFile);
  const importPath = createRelativeImportPath(outputFile, inputFile);
  const page = pageFile
    ? buildDefinition(
        importPath,
        "Page",
        (_, alias) => `${TYPE_PAGE_ROUTE_MARKER}<typeof ${alias}>`,
      )
    : undefined;
  const query = queryExport
    ? buildDefinition(importPath, queryExport, (_, alias) =>
        createRecodeType(TYPE_KEY_QUERY, alias),
      )
    : page;
  const routes = HTTP_METHODS_EXCLUDE_OPTIONS.filter((method) => routeExports.has(method)).map(
    (method) =>
      buildDefinition(importPath, method, (type, alias) =>
        createObjectType([{ name: `$${type.toLowerCase()}`, type: `typeof ${alias}` }]),
      ),
  );

  return {
    ...(contextParams ? { contextParams: true as const } : {}),
    ...(page ? { page } : {}),
    ...(query ? { query } : {}),
    routes,
    wildcardExports: pageFile ? [] : wildcardExports,
  };
};
