import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routeTable } from "../../test-helpers/route-table.js";
import { cleanupTempDir, makeTempDir, writeTree } from "../../test-helpers/tmp-dir.js";
import { generatePathStructure } from "./generate-path-structure.js";
import { scanRouteTable } from "./route-table-scanner.js";

const readNextRouteTable = vi.hoisted(() =>
  vi.fn<(...args: unknown[]) => ReturnType<typeof routeTable>>(),
);
vi.mock("./next-route-table.js", () => ({ readNextRouteTable }));
describe("metadata-driven RPC generation", () => {
  let directory: string;
  beforeEach(() => {
    directory = makeTempDir();
    vi.spyOn(process, "cwd").mockReturnValue(directory);
    writeTree(directory, {
      app: {
        "page.tsx": "export default function Page() {}",
        "route.api.ts": "export const GET = () => Response.json({ ok: true });",
        other: {
          "page.tsx": "export type Query = { view: string }; export default function Page() {}",
        },
      },
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    cleanupTempDir(directory);
  });
  it("uses metadata params and custom handler mappings without inspecting folder names", () => {
    readNextRouteTable.mockReturnValue(
      routeTable(path.join(directory, "app"), [
        { pathname: "/api/[[...parts]]", paramsType: "{ parts?: string[] }", file: "route.api.ts" },
      ]),
    );
    const generated = generatePathStructure(
      path.join(directory, "rpc.ts"),
      path.join(directory, "app"),
    );
    expect(generated.pathStructure).toContain('"_____parts"');
    expect(generated.pathStructure).toContain('"$get"');
    expect(generated.paramsTypes[0]!.paramsType).toContain(
      "export type UrlParams = { parts?: string[] }",
    );
    expect(generated.pathStructure).toContain("import type { GET as");
  });
  it("requires explicit page selection and retains each source association", () => {
    const entries = routeTable(path.join(directory, "app"), [
      { pathname: "/same", file: "page.tsx", kind: "page" },
      { pathname: "/same", file: "other/page.tsx", kind: "page" },
    ]);

    readNextRouteTable.mockReturnValue(entries);
    expect(() =>
      scanRouteTable(path.join(directory, "rpc.ts"), path.join(directory, "app")),
    ).toThrow("Multiple page sources");
    writeTree(directory, { "rpc4next.config.json": '{"pageSources":{"/same":"other/page.tsx"}}' });
    const result = scanRouteTable(path.join(directory, "rpc.ts"), path.join(directory, "app"));
    expect(result.pageManifests).toHaveLength(2);
    expect(result.imports.map((item) => item.path)).toEqual(["./app/other/page"]);
    writeTree(directory, { "rpc4next.config.json": '{"pageSources":{"/same":"missing.tsx"}}' });
    expect(() =>
      scanRouteTable(path.join(directory, "rpc.ts"), path.join(directory, "app")),
    ).toThrow("does not identify a page source");
  });
  it("separates explicit source context from URL params", () => {
    writeTree(directory, {
      app: {
        "page.tsx":
          "export type RpcContextParams = { tenant: string }; export default function Page() {}",
      },
    });
    readNextRouteTable.mockReturnValue(
      routeTable(path.join(directory, "app"), [
        { pathname: "/photo/[id]", paramsType: "{ id: string }", file: "page.tsx", kind: "page" },
      ]),
    );
    const result = generatePathStructure(
      path.join(directory, "rpc.ts"),
      path.join(directory, "app"),
    );
    expect(result.paramsTypes[0]!.paramsType).toContain(
      'export type ContextParams = import("./page").RpcContextParams',
    );
    expect(result.paramsTypes[0]!.paramsType).toContain("export type UrlParams = { id: string }");
    expect(result.pathStructure).not.toContain("tenant");
  });
  it("preserves static segment boundaries and proxy-reserved keys", () => {
    for (const [url, key] of [
      ["/a%2Fb", "a/b"],
      ["/_escaped", "%5Fescaped"],
      ["/_a%2523b", "%5Fa%2523b"],
      ["/$url", "%24url"],
      ["/a%2523b", "a%2523b"],
    ]) {
      readNextRouteTable.mockReturnValue(
        routeTable(path.join(directory, "app"), [
          { pathname: url!, file: "page.tsx", kind: "page" },
        ]),
      );
      const result = scanRouteTable(path.join(directory, "rpc.ts"), path.join(directory, "app"));
      expect(result.pathStructure).toContain(`${JSON.stringify(key)}:`);
      expect(result.paramsTypes[0]!.pathname).toBe(url);
    }
  });
  it("parses the captured source and only rereads it when validating the snapshot", () => {
    const app = path.join(directory, "app");
    const file = path.join(app, "route.api.ts");
    readNextRouteTable.mockReturnValue(routeTable(app, [{ pathname: "/", file: "route.api.ts" }]));
    const read = vi.spyOn(fs, "readFileSync");
    const sourceReads = () => read.mock.calls.filter(([target]) => target === file);

    const result = scanRouteTable(path.join(directory, "rpc.ts"), app);
    expect(result.pathStructure).toContain('"$get"');
    expect(sourceReads()).toHaveLength(1);
    result.validateSnapshot();
    expect(sourceReads()).toHaveLength(2);
  });

  it("rejects changed source snapshots before publishing", () => {
    readNextRouteTable.mockReturnValue(
      routeTable(path.join(directory, "app"), [{ pathname: "/", file: "route.api.ts" }]),
    );
    const result = scanRouteTable(path.join(directory, "rpc.ts"), path.join(directory, "app"));
    writeTree(directory, { app: { "route.api.ts": "export const POST = () => new Response();" } });
    expect(result.validateSnapshot).toThrow("changed during generation");
  });
});
