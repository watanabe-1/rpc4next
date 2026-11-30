import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { cleanupTempDir, makeTempDir } from "../../test-helpers/tmp-dir.js";
import {
  NEWLINE,
  RPC4NEXT_CLIENT_TEST_GENERATED_IMPORT_PATH,
  RPC4NEXT_GENERATED_SCHEMA_VERSION,
  RPC4NEXT_CLIENT_IMPORT_PATH,
  RPC4NEXT_SERVER_GENERATED_IMPORT_PATH,
  STATEMENT_TERMINATOR,
  TYPE_KEY_PARAMS,
  TYPE_KEY_QUERY,
  TYPE_RPC_ENDPOINT,
  TYPE_RPC_GENERATED_PATH_STRUCTURE,
} from "./constants.js";
import {
  generatePathStructure,
  generateTestManifest,
  ROUTE_CONTRACT_GENERATED_MARKER,
} from "./generate-path-structure.js";

const scanAppDir = vi.hoisted(() => vi.fn<(...args: unknown[]) => unknown>());
vi.mock("./route-table-scanner.js", () => ({
  scanRouteTable: scanAppDir,
}));

vi.mock("./type-utils.js", () => ({
  createImport: vi.fn<(type: string, importPath: string) => string>(
    (type, importPath) => `import type { ${type} } from "${importPath}";`,
  ),
  createStringLiteral: vi.fn<(value: string) => string>((value) => JSON.stringify(value)),
  createValueImport: vi.fn<(name: string, importPath: string, importAlias?: string) => string>(
    (name, importPath, importAlias) =>
      importAlias
        ? `import { ${name} as ${importAlias} } from "${importPath}";`
        : `import { ${name} } from "${importPath}";`,
  ),
}));

describe("generatePathStructure", () => {
  let tmpDir: string | null = null;

  afterEach(() => {
    cleanupTempDir(tmpDir);
    tmpDir = null;
    scanAppDir.mockReset();
  });

  it("should generate correct type definitions and imports", () => {
    tmpDir = makeTempDir();

    scanAppDir.mockReturnValue({
      pathStructure: `{ home: ${TYPE_RPC_ENDPOINT}, user: { id: ${TYPE_KEY_PARAMS} }, ${TYPE_KEY_QUERY}}`,
      imports: [
        {
          path: "./routes/home",
          statement: "import Home from './routes/home';",
        },
        {
          path: "./routes/user",
          statement: "import User from './routes/user';",
        },
      ],
      paramsTypes: [
        {
          paramsType: '{ "hoge": string }',
          contextParamsType: "{}",
          dirPath: path.join(tmpDir, "[hoge]", "bar"),
          pathname: "/demo/[hoge]/bar",
        },
      ],
    });

    const outputPath = path.join(tmpDir, "output");
    const baseDir = path.join(tmpDir, "base");
    const { pathStructure, paramsTypes } = generatePathStructure(outputPath, baseDir);

    const expectedImports =
      `import type { ${TYPE_RPC_GENERATED_PATH_STRUCTURE} ,${TYPE_RPC_ENDPOINT} ,${TYPE_KEY_PARAMS} ,${TYPE_KEY_QUERY} } from "${RPC4NEXT_CLIENT_IMPORT_PATH}"${STATEMENT_TERMINATOR}${NEWLINE}` +
      `import Home from './routes/home';${NEWLINE}import User from './routes/user';`;

    const expectedTypeDefinition = `export type PathStructure = ${TYPE_RPC_GENERATED_PATH_STRUCTURE}<{ home: ${TYPE_RPC_ENDPOINT}, user: { id: ${TYPE_KEY_PARAMS} }, ${TYPE_KEY_QUERY}}, ${RPC4NEXT_GENERATED_SCHEMA_VERSION}>${STATEMENT_TERMINATOR}`;

    expect(pathStructure).toBe(
      [ROUTE_CONTRACT_GENERATED_MARKER, "", expectedImports, "", expectedTypeDefinition].join(
        NEWLINE,
      ),
    );
    expect(paramsTypes).toStrictEqual([
      {
        paramsType: [
          ROUTE_CONTRACT_GENERATED_MARKER,
          "",
          `import type { ProcedureRouteContract } from "${RPC4NEXT_SERVER_GENERATED_IMPORT_PATH}";`,
          "",
          'export type UrlParams = { "hoge": string };',
          "export type ContextParams = {};",
          "export type Params = UrlParams & ContextParams;",
          'export type RouteContract = ProcedureRouteContract<"/demo/[hoge]/bar", UrlParams, ContextParams>;',
          "",
          "export const routeContract = {",
          '  pathname: "/demo/[hoge]/bar",',
          "  params: {} as Params,",
          "} as RouteContract;",
        ].join(NEWLINE),
        dirPath: path.join(tmpDir, "[hoge]", "bar"),
      },
    ]);
  });

  it("should handle cases with no imports", () => {
    tmpDir = makeTempDir();

    scanAppDir.mockReturnValue({
      pathStructure: `{ dashboard: ${TYPE_RPC_ENDPOINT} }`,
      imports: [],
      paramsTypes: [],
    });

    const outputPath = path.join(tmpDir, "output");
    const baseDir = path.join(tmpDir, "base");
    const { pathStructure, paramsTypes } = generatePathStructure(outputPath, baseDir);

    const expectedImports = `import type { ${TYPE_RPC_GENERATED_PATH_STRUCTURE} ,${TYPE_RPC_ENDPOINT} } from "${RPC4NEXT_CLIENT_IMPORT_PATH}"${STATEMENT_TERMINATOR}${NEWLINE}${NEWLINE}`;
    const expectedTypeDefinition = `export type PathStructure = ${TYPE_RPC_GENERATED_PATH_STRUCTURE}<{ dashboard: ${TYPE_RPC_ENDPOINT} }, ${RPC4NEXT_GENERATED_SCHEMA_VERSION}>${STATEMENT_TERMINATOR}`;

    expect(pathStructure).toBe(
      [ROUTE_CONTRACT_GENERATED_MARKER, "", expectedImports, expectedTypeDefinition].join(NEWLINE),
    );
    expect(paramsTypes).toStrictEqual([]);
  });

  it("orders imports by UTF-16 code units, including digits and Unicode", () => {
    const paths = ["./ä/route", "./item2/route", "./z/route", "./item10/route", "./[id]/route"];
    scanAppDir.mockReturnValue({
      pathStructure: "{}",
      imports: paths.map((importPath) => ({
        path: importPath,
        statement: `import type { Route } from "${importPath}";`,
      })),
      paramsTypes: [],
    });

    const { pathStructure } = generatePathStructure("output.ts", "app");

    expect(pathStructure.split(NEWLINE).filter((line) => line.includes("{ Route }"))).toEqual([
      'import type { Route } from "./[id]/route";',
      'import type { Route } from "./item10/route";',
      'import type { Route } from "./item2/route";',
      'import type { Route } from "./z/route";',
      'import type { Route } from "./ä/route";',
    ]);
  });

  it("should generate an empty path structure for apps without endpoints", () => {
    tmpDir = makeTempDir();

    scanAppDir.mockReturnValue({
      pathStructure: "",
      imports: [],
      paramsTypes: [],
    });

    const outputPath = path.join(tmpDir, "output");
    const baseDir = path.join(tmpDir, "base");
    const { pathStructure } = generatePathStructure(outputPath, baseDir);

    expect(pathStructure).toContain("export type PathStructure = RpcGeneratedPathStructure<{},");
  });

  it("should escape generated route contract pathnames", () => {
    tmpDir = makeTempDir();

    scanAppDir.mockReturnValue({
      pathStructure: TYPE_RPC_ENDPOINT,
      imports: [],
      paramsTypes: [
        {
          paramsType: "{}",
          contextParamsType: "{}",
          dirPath: path.join(tmpDir, "%22quoted"),
          pathname: '/"quoted',
        },
      ],
    });

    const { paramsTypes } = generatePathStructure(
      path.join(tmpDir, "output"),
      path.join(tmpDir, "base"),
    );

    expect(paramsTypes[0].paramsType).toContain(
      'export type RouteContract = ProcedureRouteContract<"/\\"quoted", UrlParams, ContextParams>;',
    );
    expect(paramsTypes[0].paramsType).toContain('  pathname: "/\\"quoted",');
  });

  it("generates a test manifest from scanned route files", () => {
    tmpDir = makeTempDir();

    const outputPath = path.join(tmpDir, "src", "generated", "rpc-test-manifest.ts");
    const routePath = path.join(tmpDir, "app", "api", "users", "[userId]", "route.ts");
    const manifest = generateTestManifest(outputPath, [
      {
        fullPath: routePath,
        methods: ["GET", "POST"],
        pathname: "/api/users/[userId]",
      },
    ]);

    expect(manifest).toContain('import "rpc4next/server-only";');
    expect(manifest).toContain(
      `import type { RpcTestPage, RpcTestPageModule, RpcTestRoute, RpcTestRouteModule } from "${RPC4NEXT_CLIENT_TEST_GENERATED_IMPORT_PATH}";`,
    );
    expect(manifest).not.toContain("rpc4next-test-manifest-client-bundle-leak-sentinel");
    expect(manifest).not.toContain("__rpc4nextTestRouteManifestBundleSentinel");
    expect(manifest).toContain('methods: ["GET", "POST"]');
    expect(manifest).toContain('load: () => import("');
    expect(manifest).toContain('pathname: "/api/users/[userId]"');
    expect(manifest).toContain("] as const satisfies readonly RpcTestRoute[];");
    expect(manifest).toContain("] as const satisfies readonly RpcTestPage[];");
  });

  it("generates a test page manifest from scanned page files", () => {
    tmpDir = makeTempDir();

    const outputPath = path.join(tmpDir, "src", "generated", "rpc-test-manifest.ts");
    const pagePath = path.join(tmpDir, "app", "photo", "[id]", "page.tsx");
    const manifest = generateTestManifest(
      outputPath,
      [
        {
          fullPath: path.join(tmpDir, "app", "api", "users", "route.ts"),
          methods: ["GET"],
          pathname: "/api/users",
        },
      ],
      [
        {
          fullPath: pagePath,
          pathname: "/photo/[id]",
        },
      ],
    );

    expect(manifest).toContain("export const testRoutes = [");
    expect(manifest).toContain("export const testPages = [");
    expect(manifest).toContain('pathname: "/photo/[id]"');
    expect(manifest).toContain('file: "../../app/photo/[id]/page"');
    expect(manifest).toContain('load: () => import("');
  });

  it("can include a bundle leak sentinel for library bundle tests", () => {
    tmpDir = makeTempDir();

    const outputPath = path.join(tmpDir, "src", "generated", "rpc-test-manifest.ts");
    const manifest = generateTestManifest(
      outputPath,
      [
        {
          fullPath: path.join(tmpDir, "app", "api", "users", "route.ts"),
          methods: ["GET"],
          pathname: "/api/users",
        },
      ],
      { includeBundleLeakSentinel: true },
    );

    expect(manifest).toContain("rpc4next-test-manifest-client-bundle-leak-sentinel");
    expect(manifest).toContain("__rpc4nextTestRouteManifestBundleSentinel");
  });
});
