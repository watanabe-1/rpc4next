import path from "node:path";

import { compareStrings } from "../cli/core/compare-strings.js";
import type { NextRouteEntry } from "../cli/core/next-route-table.js";

/** Explicit metadata fixtures; this helper does not interpret filesystem routes. */
export const routeTable = (
  baseDir: string,
  fixtures: { pathname: string; paramsType?: string; file: string; kind?: "page" | "handler" }[],
): NextRouteEntry[] => {
  const table = new Map<string, NextRouteEntry>();
  for (const { pathname, paramsType = "{}", file, kind = "handler" } of fixtures) {
    let entry = table.get(pathname);
    if (!entry) {
      entry = { pathname, paramsType, sources: [] };
      table.set(pathname, entry);
    }
    entry.sources.push({ fullPath: path.resolve(baseDir, file), kind });
  }

  return [...table.values()].sort((a, b) => compareStrings(a.pathname, b.pathname));
};
