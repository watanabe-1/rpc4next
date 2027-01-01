import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cleanupTempDir, makeTempDir, writeTree } from "../../test-helpers/tmp-dir.js";
import { metadataRevision, readNextRouteTable } from "./next-route-table.js";

describe("Next.js output adapter", () => {
  let directory: string;
  const routes =
    'type AppRoutes = "/photo/[id]"; type AppRouteHandlerRoutes = "/api/[[...parts]]"; interface ParamMap { "/photo/[id]": { id: string }; "/api/[[...parts]]": { parts?: string[] } }';
  const validator = (strict: boolean) =>
    [
      ["AppPageConfig", "/photo/[id]", "../../app/photo/[id]/page.js"],
      ["AppPageConfig", "/photo/[id]", "../../app/feed/@modal/(..)photo/[id]/page.js"],
      ["RouteHandlerConfig", "/api/[[...parts]]", "../../app/api/[[...parts]]/route.api.js"],
    ]
      .map(
        ([kind, url, file]) =>
          `{ const handler = {} as typeof import(${JSON.stringify(file)}); ${strict ? `handler satisfies ${kind}<${JSON.stringify(url)}>` : `type Check<T extends ${kind}<${JSON.stringify(url)}>> = T`} }`,
      )
      .join("\n");
  beforeEach(() => {
    directory = makeTempDir();
    vi.spyOn(process, "cwd").mockReturnValue(directory);
    writeTree(directory, {
      "package.json": "{}",
      "node_modules/next/package.json": '{"version":"16.4.6"}',
      "next-env.d.ts": 'import "./build/types/routes.d.ts";',
      "build/types/routes.d.ts": routes,
      "build/types/validator.ts": validator(false),
      "app/photo/[id]/page.tsx": "export default function Page() {}",
      "app/feed/@modal/(..)photo/[id]/page.tsx": "export default function Page() {}",
      "app/api/[[...parts]]/route.api.ts": "export const GET = () => new Response();",
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    cleanupTempDir(directory);
  });
  it("preserves source variants, custom extensions and optional params in both validator formats", () => {
    const normal = readNextRouteTable(path.join(directory, "app"));
    expect(
      normal.map(({ pathname, paramsType, sources }) => [pathname, paramsType, sources.length]),
    ).toEqual([
      ["/api/[[...parts]]", "{ parts?: string[] }", 1],
      ["/photo/[id]", "{ id: string }", 2],
    ]);
    writeTree(directory, { "build/types/validator.ts": validator(true) });
    expect(readNextRouteTable(path.join(directory, "app"))).toEqual(normal);
  });
  it("identifies missing metadata and how to generate it", () => {
    writeTree(directory, { "next-env.d.ts": 'import "./other/types/routes.d.ts";' });
    const types = path.join(directory, "other/types");
    expect(() => readNextRouteTable(path.join(directory, "app"))).toThrow(
      `Missing ${path.join(types, "routes.d.ts")}, ${path.join(types, "validator.ts")}. Run next typegen`,
    );
  });
  it("only requests root params when the watcher needs a complete revision", () => {
    const app = path.join(directory, "app");
    expect(() => metadataRevision(app)).not.toThrow();
    expect(() => metadataRevision(app, true)).toThrow(
      `Missing ${path.join(directory, "build/types/root-params.d.ts")}. Run next typegen`,
    );
  });
  it("rejects a route union without source mappings", () => {
    writeTree(directory, { "build/types/validator.ts": "" });
    expect(() => readNextRouteTable(path.join(directory, "app"))).toThrow("Missing page mapping");
  });
  it("rejects a source that disappeared before Next updated its output", () => {
    writeTree(directory, {
      "build/types/validator.ts": validator(false).replace("route.api.js", "missing.js"),
    });
    expect(() => readNextRouteTable(path.join(directory, "app"))).toThrow("resolves to 0 files");
  });
  it.each(["16.3.0", "16.3.1", "16.4.6", "16.4.7", "16.10.0", "16.3.0+build.1"])(
    "accepts supported Next.js version %s",
    (version) => {
      writeTree(directory, { "node_modules/next/package.json": JSON.stringify({ version }) });
      expect(readNextRouteTable(path.join(directory, "app"))).toHaveLength(2);
    },
  );
  it.each([
    "15.5.0",
    "16.0.0",
    "16.2.99",
    "17.0.0",
    "16.3.0-canary.1",
    "16.4.7-canary.1",
    "16.03.0",
    "16.3.00",
    "16.3",
    "16.3.0\n",
    undefined,
    null,
    16.3,
  ])("rejects unsupported or invalid Next.js version %s", (version) => {
    writeTree(directory, { "node_modules/next/package.json": JSON.stringify({ version }) });
    expect(() => readNextRouteTable(path.join(directory, "app"))).toThrow(
      `Unsupported Next.js version ${String(version)}; supported: ^16.3.0.`,
    );
  });
  it("honors an explicit metadata directory", () => {
    writeTree(directory, {
      "rpc4next.config.json": '{"nextTypesDir":"build/types"}',
      "next-env.d.ts": "",
    });
    expect(readNextRouteTable(path.join(directory, "app"))).toHaveLength(2);
  });
  it("accepts page-only metadata after the last handler is removed", () => {
    expect(readNextRouteTable(path.join(directory, "app"))).toHaveLength(2);
    writeTree(directory, {
      "build/types/routes.d.ts":
        'type AppRoutes = "/photo/[id]"; interface ParamMap { "/photo/[id]": { id: string } }',
      "build/types/validator.ts":
        '{ const handler = {} as typeof import("../../app/photo/[id]/page.js"); handler satisfies AppPageConfig<"/photo/[id]"> }',
    });
    expect(readNextRouteTable(path.join(directory, "app"))).toEqual([
      {
        pathname: "/photo/[id]",
        paramsType: "{ id: string }",
        sources: [{ fullPath: path.join(directory, "app/photo/[id]/page.tsx"), kind: "page" }],
      },
    ]);
    writeTree(directory, { "build/types/validator.ts": validator(false) });
    expect(() => readNextRouteTable(path.join(directory, "app"))).toThrow(
      "is absent from its route union",
    );
  });
});
