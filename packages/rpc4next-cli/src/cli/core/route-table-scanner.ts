import fs from "node:fs";
import path from "node:path";
import {
  CATCH_ALL_PREFIX,
  DYNAMIC_PREFIX,
  encodeRouteParamName,
  HTTP_METHOD_FUNC_KEYS,
  OPTIONAL_CATCH_ALL_PREFIX,
} from "rpc4next-shared";

import { loadCliConfig } from "../config.js";
import { compareStrings } from "./compare-strings.js";
import { INDENT, NEWLINE, TYPE_KEY_PARAMS, TYPE_RPC_ENDPOINT } from "./constants.js";
import { readNextRouteTable } from "./next-route-table.js";
import { createRelativeImportPath, toPosixPath } from "./path-utils.js";
import { scanEndpointFile } from "./scan-utils.js";
import { createRecodeType, createStringLiteral } from "./type-utils.js";

export type RouteManifest = {
  fullPath: string;
  pathname: string;
  methods: ReturnType<typeof scanEndpointFile>["routes"][number]["exportName"][];
};
export type PageManifest = { fullPath: string; pathname: string; queryExport?: "Query" };
type Node = { fragments: Set<string>; children: Map<string, Node> };
const node = (): Node => ({ fragments: new Set(), children: new Map() });
const reservedKeys = new Set(["then", "$url", "$match", "$render", ...HTTP_METHOD_FUNC_KEYS]);
const keyFor = (segment: string): { key: string; param?: string } => {
  const optional = segment.startsWith("[[...") && segment.endsWith("]]");
  const catchAll = segment.startsWith("[...") && segment.endsWith("]");
  const dynamic = segment.startsWith("[") && segment.endsWith("]");
  if (optional || catchAll || dynamic) {
    const param = segment.slice(optional ? 5 : catchAll ? 4 : 1, optional ? -2 : -1);
    const prefix = optional
      ? OPTIONAL_CATCH_ALL_PREFIX
      : catchAll
        ? CATCH_ALL_PREFIX
        : DYNAMIC_PREFIX;

    return { key: `${prefix}${encodeRouteParamName(param)}`, param };
  }
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    /* Preserve malformed escapes. */
  }
  if (decoded.startsWith("_"))
    return { key: segment.startsWith("_") ? `%5F${segment.slice(1)}` : segment };
  if (reservedKeys.has(decoded))
    return { key: `%${decoded.charCodeAt(0).toString(16).toUpperCase()}${decoded.slice(1)}` };

  return { key: decoded.startsWith("_") || /%[0-9a-f]{2}/i.test(decoded) ? segment : decoded };
};
const render = (tree: Node, indent = ""): string => {
  const fragments = [...tree.fragments];
  if (tree.children.size) {
    const next = indent + INDENT;
    const children = [...tree.children]
      .sort(([a], [b]) => compareStrings(a, b))
      .map(([key, child]) => `${next}${createStringLiteral(key)}: ${render(child, next)}`);
    fragments.push(`{${NEWLINE}${children.join(`,${NEWLINE}`)}${NEWLINE}${indent}}`);
  }

  return fragments.join(" & ");
};
const sourceKey = (file: string) => toPosixPath(path.resolve(file));

export const scanRouteTable = (outputPath: string, baseDir: string) => {
  const entries = readNextRouteTable(baseDir);
  const sourceContents = new Map(
    entries.flatMap((entry) =>
      entry.sources.map(
        (source) => [source.fullPath, fs.readFileSync(source.fullPath, "utf8")] as const,
      ),
    ),
  );
  const { pageSources = {} } = loadCliConfig();
  for (const [pathname, selected] of Object.entries(pageSources)) {
    if (
      !entries.some(
        (entry) =>
          entry.pathname === pathname &&
          entry.sources.some(
            (source) =>
              source.kind === "page" &&
              sourceKey(source.fullPath) === sourceKey(path.resolve(baseDir, selected)),
          ),
      )
    ) {
      throw new Error(
        `pageSources[${JSON.stringify(pathname)}] does not identify a page source for this URL: ${selected}`,
      );
    }
  }
  const root = node();
  const imports: { statement: string; path: string }[] = [];
  const paramsTypes: {
    paramsType: string;
    contextParamsType: string;
    dirPath: string;
    pathname: string;
  }[] = [];
  const pageManifests: PageManifest[] = [];
  const routeManifests: RouteManifest[] = [];
  const wildcardExports: { file: string; source: string }[] = [];
  const directories = new Map<string, string>();
  for (const entry of entries) {
    const pages = entry.sources.filter((source) => source.kind === "page");
    const configured = pageSources[entry.pathname];
    if (pages.length > 1 && configured === undefined) {
      throw new Error(
        `Multiple page sources resolve to ${entry.pathname}. Configure pageSources with one of: ${pages.map((s) => toPosixPath(path.relative(baseDir, s.fullPath))).join(", ")}`,
      );
    }
    const selected =
      configured === undefined ? pages[0]?.fullPath : path.resolve(baseDir, configured);
    let current = root;
    const params: string[] = [];
    const segments = entry.pathname.split("/").filter(Boolean);
    // URL spelling belongs to Next. Split before decoding static segments.
    for (const [index, segment] of segments.entries()) {
      const { key, param } = keyFor(segment);
      let child = current.children.get(key);
      if (!child) {
        child = node();
        current.children.set(key, child);
      }
      current = child;
      if (param) params.push(param);
      if (params.length && index < segments.length - 1)
        current.fragments.add(
          createRecodeType(
            TYPE_KEY_PARAMS,
            `Pick<${entry.paramsType}, ${params.map(createStringLiteral).join(" | ")}>`,
          ),
        );
    }
    current.fragments.add(TYPE_RPC_ENDPOINT);
    if (entry.paramsType.replace(/\s/g, "") !== "{}")
      current.fragments.add(createRecodeType(TYPE_KEY_PARAMS, entry.paramsType));
    for (const source of entry.sources) {
      const endpoint = scanEndpointFile(outputPath, source.fullPath, source.kind);
      const dirPath = path.dirname(source.fullPath);
      const contextParamsType = endpoint.contextParams
        ? `import(${createStringLiteral(createRelativeImportPath(path.join(dirPath, "route-contract.ts"), source.fullPath))}).RpcContextParams`
        : "{}";
      const contractKey = JSON.stringify([entry.pathname, entry.paramsType, contextParamsType]);
      const existing = directories.get(sourceKey(dirPath));
      if (existing && existing !== contractKey)
        throw new Error(`Multiple route contracts in ${dirPath}.`);
      if (!existing)
        paramsTypes.push({
          dirPath,
          pathname: entry.pathname,
          paramsType: entry.paramsType,
          contextParamsType,
        });
      directories.set(sourceKey(dirPath), contractKey);
      wildcardExports.push(
        ...endpoint.wildcardExports.map((wildcard) => ({
          file: source.fullPath,
          source: wildcard,
        })),
      );
      if (source.kind === "page")
        pageManifests.push({
          fullPath: source.fullPath,
          pathname: entry.pathname,
          ...(endpoint.query?.exportName === "Query" ? { queryExport: "Query" as const } : {}),
        });
      if (source.kind === "handler" && endpoint.routes.length)
        routeManifests.push({
          fullPath: source.fullPath,
          pathname: entry.pathname,
          methods: endpoint.routes.map((route) => route.exportName),
        });
      if (source.kind === "page" && sourceKey(source.fullPath) !== sourceKey(selected!)) continue;
      const definitions = [endpoint.query, ...(source.kind === "handler" ? endpoint.routes : [])];
      for (const definition of definitions) {
        if (!definition) continue;
        imports.push({ statement: definition.importStatement, path: definition.importPath });
        current.fragments.add(definition.type);
      }
    }
  }
  const validateSnapshot = () => {
    if (
      JSON.stringify(readNextRouteTable(baseDir)) !== JSON.stringify(entries) ||
      [...sourceContents].some(
        ([file, source]) => !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== source,
      )
    )
      throw new Error(
        "Routes or source modules changed during generation; retry after Next.js updates.",
      );
  };

  return {
    pathStructure: render(root),
    imports,
    paramsTypes,
    pageManifests,
    routeManifests,
    wildcardExports,
    validateSnapshot,
  };
};
