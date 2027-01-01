import { findPagesDir } from "next/dist/lib/find-pages-dir.js";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routeTable } from "../../test-helpers/route-table.js";
import { cleanupTempDir, makeTempDir, writeTree } from "../../test-helpers/tmp-dir.js";
import { ROUTE_CONTRACT_GENERATED_MARKER } from "../core/generate-path-structure.js";
import { handleInitCommand } from "./init-command.js";
import { INIT_TEMPLATE_FILES } from "./templates.js";

const readNextRouteTable = vi.hoisted(() =>
  vi.fn<(...args: unknown[]) => ReturnType<typeof routeTable>>(),
);
vi.mock("../core/next-route-table.js", () => ({ readNextRouteTable }));

describe("handleInitCommand", () => {
  const originalCwd = process.cwd();
  let tmpDir: string | null = null;
  const logger = {
    error: vi.fn<(...args: unknown[]) => void>(),
    info: vi.fn<(...args: unknown[]) => void>(),
    success: vi.fn<(...args: unknown[]) => void>(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    readNextRouteTable.mockReturnValue([]);
    tmpDir = makeTempDir();
    process.chdir(tmpDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    cleanupTempDir(tmpDir);
    tmpDir = null;
  });

  it("rejects unresolved template links before creating files even with force", () => {
    fs.mkdirSync("app/_rpc", { recursive: true });
    fs.symlinkSync(path.resolve("missing"), "app/_rpc/errors.ts", "junction");

    expect(handleInitCommand({ force: true }, logger)).toBe(1);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("unresolved symbolic link"));
    expect(fs.existsSync("rpc4next.config.json")).toBe(false);
    expect(fs.existsSync("src/lib/rpc-client.ts")).toBe(false);
  });

  it("creates the default init files", () => {
    const result = handleInitCommand({}, logger);

    expect(result).toBe(0);

    for (const file of [
      "rpc4next.config.json",
      "src/generated/rpc.ts",
      "src/lib/rpc-client.ts",
      "app/_rpc/errors.ts",
      "app/_rpc/route-procedure.ts",
      "app/_rpc/page-procedure.ts",
    ]) {
      expect(fs.existsSync(path.join(process.cwd(), file))).toBe(true);
      expect(logger.info).toHaveBeenCalledWith(`created ${file}`);
    }

    const errors = fs.readFileSync("app/_rpc/errors.ts", "utf8");
    expect(errors.match(/console\.error\([^;]*\);/g)).toEqual([
      'console.error("[rpc4next] Unexpected procedure error");',
    ]);
    expect(fs.readFileSync("rpc4next.config.json", "utf8")).toBe(
      `${JSON.stringify(
        {
          baseDir: "app",
          outputPath: "src/generated/rpc.ts",
          paramsFile: "route-contract.ts",
        },
        null,
        2,
      )}\n`,
    );
    expect(fs.readFileSync("src/generated/rpc.ts", "utf8")).toContain("export type PathStructure");
    expect(fs.readFileSync("app/_rpc/errors.ts", "utf8")).toContain("export const appRpcErrors");
    expect(fs.readFileSync("app/_rpc/route-procedure.ts", "utf8")).toContain(
      "export const appRouteProcedure",
    );
    expect(fs.readFileSync("app/_rpc/page-procedure.ts", "utf8")).toContain(
      "export const appPageProcedure",
    );
  });

  it("preserves dollar sequences in generated client imports", () => {
    const config = { baseDir: "app", outputPath: "types/$&/$$rpc.ts" };
    writeTree(process.cwd(), { "rpc4next.config.json": JSON.stringify(config) });

    expect(handleInitCommand({}, logger)).toBe(0);
    expect(fs.existsSync(config.outputPath)).toBe(true);
    expect(fs.readFileSync("src/lib/rpc-client.ts", "utf8")).toContain(
      'from "../../types/$&/$$rpc"',
    );
  });

  it("does not overwrite existing files by default", () => {
    const oldContent = "existing file\n";
    const oldConfig = JSON.stringify({
      baseDir: "app",
      outputPath: "src/generated/rpc.ts",
      paramsFile: "route-contract.ts",
      custom: "preserved",
    });

    writeTree(process.cwd(), {
      "rpc4next.config.json": oldConfig,
      src: {
        generated: {
          "rpc.ts": oldContent,
        },
        lib: {
          "rpc-client.ts": oldContent,
        },
      },
      app: {
        _rpc: Object.fromEntries(
          INIT_TEMPLATE_FILES.filter((file) => file.path.startsWith("app/_rpc/")).map((file) => [
            path.basename(file.path),
            oldContent,
          ]),
        ),
      },
    });

    const result = handleInitCommand({}, logger);

    expect(result).toBe(0);

    for (const file of [
      "rpc4next.config.json",
      "src/generated/rpc.ts",
      "src/lib/rpc-client.ts",
      "app/_rpc/errors.ts",
      "app/_rpc/route-procedure.ts",
      "app/_rpc/page-procedure.ts",
    ]) {
      expect(fs.readFileSync(file, "utf8")).toBe(
        file === "rpc4next.config.json" ? oldConfig : oldContent,
      );
      expect(logger.info).toHaveBeenCalledWith(`skipped ${file}`);
    }
  });

  it("overwrites existing files with force", () => {
    const oldGenerated = `${ROUTE_CONTRACT_GENERATED_MARKER}\nold generated\n`;
    writeTree(process.cwd(), {
      "rpc4next.config.json":
        '{"baseDir":"app","outputPath":"src/generated/rpc.ts","paramsFile":"route-contract.ts"}',
      src: {
        generated: {
          "rpc.ts": oldGenerated,
        },
        lib: {
          "rpc-client.ts": "old client\n",
        },
      },
      app: {
        _rpc: {
          "errors.ts": "old errors\n",
          "route-procedure.ts": "old route procedure\n",
          "page-procedure.ts": "old page procedure\n",
        },
      },
    });

    const result = handleInitCommand({ force: true }, logger);

    expect(result).toBe(0);
    expect(fs.readFileSync("rpc4next.config.json", "utf8")).not.toBe("old config\n");
    expect(fs.readFileSync("src/generated/rpc.ts", "utf8")).not.toBe(oldGenerated);
    expect(fs.readFileSync("src/lib/rpc-client.ts", "utf8")).not.toBe("old client\n");
    expect(logger.info).toHaveBeenCalledWith("created src/generated/rpc.ts");
  });

  it("does not write files during dry-run", () => {
    const result = handleInitCommand({ dryRun: true }, logger);

    expect(result).toBe(0);
    expect(fs.existsSync("rpc4next.config.json")).toBe(false);
    expect(fs.existsSync("src/generated/rpc.ts")).toBe(false);
    expect(fs.existsSync("app/_rpc/errors.ts")).toBe(false);
    expect(logger.info).toHaveBeenCalledWith("dry-run rpc4next.config.json");
    expect(logger.info).toHaveBeenCalledWith("dry-run src/generated/rpc.ts");
  });

  it.each([{}, { force: true }])(
    "preserves Next.js discovery of src/app with options %j",
    (options) => {
      writeTree(process.cwd(), {
        src: {
          app: {
            "layout.tsx": "export default function Layout() { return null; }",
            "page.tsx": "export default function Page() { return null; }",
            api: { ping: { "route.ts": "export const GET = () => Response.json({ ok: true });" } },
          },
        },
      });
      const before = findPagesDir(process.cwd()).appDir;
      readNextRouteTable.mockReturnValue(
        routeTable(process.cwd(), [
          { pathname: "/", file: "src/app/page.tsx", kind: "page" },
          { pathname: "/api/ping", file: "src/app/api/ping/route.ts" },
        ]),
      );

      expect(handleInitCommand(options, logger)).toBe(0);
      expect(findPagesDir(process.cwd()).appDir).toBe(before);
      expect(fs.existsSync("app")).toBe(false);
      expect(JSON.parse(fs.readFileSync("rpc4next.config.json", "utf8")).baseDir).toBe("src/app");
      expect(fs.existsSync("src/app/_rpc/errors.ts")).toBe(true);
      const generated = fs.readFileSync("src/generated/rpc.ts", "utf8");
      expect(generated).toContain('"api"');
      expect(generated).toContain('"ping"');
      expect(generated).toContain('from "../app/api/ping/route"');
      expect(generated).toContain('from "../app/page"');
      expect(fs.existsSync("src/app/api/ping/route-contract.ts")).toBe(true);
      expect(handleInitCommand({}, logger)).toBe(0);
      expect(fs.readFileSync("src/generated/rpc.ts", "utf8")).toBe(generated);
      expect(fs.existsSync("app")).toBe(false);
    },
  );

  it("previews stale contract removal without deleting or listing handwritten files", () => {
    const generated = ROUTE_CONTRACT_GENERATED_MARKER + "\n";
    writeTree(process.cwd(), {
      app: {
        old: { "route-contract.ts": generated },
        other: { "route-contract.ts": "export {};" },
      },
    });
    expect(handleInitCommand({ force: true, dryRun: true }, logger)).toBe(0);
    expect(logger.info).toHaveBeenCalledWith("dry-run remove app/old/route-contract.ts");
    expect(logger.info).not.toHaveBeenCalledWith("dry-run remove app/other/route-contract.ts");
    expect(fs.readFileSync("app/old/route-contract.ts", "utf8")).toBe(generated);
  });

  it("previews contracts and the manifest only when generation will run", () => {
    writeTree(process.cwd(), {
      app: { api: { "route.ts": "export const GET = () => Response.json({});" } },
    });
    readNextRouteTable.mockReturnValue(
      routeTable(process.cwd(), [{ pathname: "/api", file: "app/api/route.ts" }]),
    );
    expect(handleInitCommand({ dryRun: true }, logger)).toBe(0);
    expect(logger.info).toHaveBeenCalledWith("dry-run app/api/route-contract.ts");
    expect(logger.info).toHaveBeenCalledWith("dry-run src/generated/rpc-test-manifest.ts");
    expect(fs.readdirSync("app/api")).toEqual(["route.ts"]);
    expect(fs.existsSync("src")).toBe(false);

    expect(handleInitCommand({}, logger)).toBe(0);
    logger.info.mockClear();
    expect(handleInitCommand({ dryRun: true }, logger)).toBe(0);
    expect(logger.info).toHaveBeenCalledWith("skipped src/generated/rpc.ts");
    expect(logger.info).toHaveBeenCalledWith("skipped rpc4next.config.json");
    expect(logger.info).not.toHaveBeenCalledWith("dry-run app/api/route-contract.ts");
  });

  it("previews src/app without creating directories", () => {
    writeTree(process.cwd(), { src: { app: {} } });
    expect(handleInitCommand({ dryRun: true }, logger)).toBe(0);
    expect(fs.readdirSync(process.cwd())).toEqual(["src"]);
    expect(fs.readdirSync("src")).toEqual(["app"]);
    expect(fs.readdirSync("src/app")).toEqual([]);
    expect(logger.info).toHaveBeenCalledWith("dry-run src/app/_rpc/errors.ts");
    expect(logger.info).toHaveBeenCalledWith("dry-run src/generated/rpc.ts");
  });

  it.each(["app", "both"])("prefers root app when %s exists", (layout) => {
    writeTree(process.cwd(), {
      app: { "page.tsx": "export default function Page() { return null; }" },
    });
    if (layout === "both") {
      writeTree(process.cwd(), {
        src: { app: { "page.tsx": "export default function Page() { return null; }" } },
      });
    }
    expect(handleInitCommand({}, logger)).toBe(0);
    expect(JSON.parse(fs.readFileSync("rpc4next.config.json", "utf8")).baseDir).toBe("app");
    expect(findPagesDir(process.cwd()).appDir).toBe(path.resolve("app"));
    expect(fs.existsSync("app/_rpc/errors.ts")).toBe(true);
    expect(fs.existsSync("src/app/_rpc")).toBe(false);
  });

  it.each([{}, { force: true }])("uses existing custom generation settings with %j", (options) => {
    readNextRouteTable.mockReturnValue(
      routeTable(process.cwd(), [{ pathname: "/api", file: "src/app/api/route.ts" }]),
    );
    const config = JSON.stringify({
      baseDir: "./src/app",
      outputPath: "types/api.ts",
      paramsFile: "rpc-contract.ts",
      testManifestOutputPath: "tests/rpc-manifest.ts",
    });
    writeTree(process.cwd(), {
      "rpc4next.config.json": config,
      src: { app: { api: { "route.ts": "export const GET = () => new Response();" } } },
    });
    expect(handleInitCommand(options, logger)).toBe(0);
    expect(fs.existsSync("app")).toBe(false);
    expect(fs.existsSync("src/generated/rpc.ts")).toBe(false);
    expect(fs.readFileSync("types/api.ts", "utf8")).toContain('"api"');
    expect(fs.existsSync("src/app/api/rpc-contract.ts")).toBe(true);
    expect(fs.existsSync("src/app/api/route-contract.ts")).toBe(false);
    expect(fs.existsSync("tests/rpc-manifest.ts")).toBe(true);
    expect(fs.readFileSync("src/lib/rpc-client.ts", "utf8")).toContain('from "../../types/api"');
    expect(JSON.parse(fs.readFileSync("rpc4next.config.json", "utf8"))).toEqual({
      ...JSON.parse(config),
      baseDir: options.force ? "src/app" : "./src/app",
    });
    expect(handleInitCommand(options, logger)).toBe(0);
    expect(fs.existsSync("app")).toBe(false);
  });

  it.each([{}, { force: true }, { dryRun: true }])(
    "accepts two-dot output directories with %j",
    (options) => {
      writeTree(process.cwd(), {
        "rpc4next.config.json": JSON.stringify({
          baseDir: "src/app",
          outputPath: "..generated/rpc.ts",
          testManifestOutputPath: "..manifests/rpc.ts",
        }),
        src: { app: { api: { "route.ts": "export const GET = () => new Response();" } } },
      });
      const appDir = findPagesDir(process.cwd()).appDir;

      expect(handleInitCommand(options, logger)).toBe(0);
      expect(logger.error).not.toHaveBeenCalled();
      expect(findPagesDir(process.cwd()).appDir).toBe(appDir);
      expect(fs.existsSync("app")).toBe(false);
      expect(fs.existsSync("..generated/rpc.ts")).toBe(!options.dryRun);
      expect(fs.existsSync("..manifests/rpc.ts")).toBe(!options.dryRun);
      expect(logger.info).toHaveBeenCalledWith(
        `${options.dryRun ? "dry-run" : "created"} ..generated/rpc.ts`,
      );
    },
  );

  it("preserves omission of paramsFile in existing config", () => {
    readNextRouteTable.mockReturnValue(
      routeTable(process.cwd(), [{ pathname: "/api", file: "src/app/api/route.ts" }]),
    );
    const config = '{"baseDir":"src/app","outputPath":"types/api.ts"}';
    writeTree(process.cwd(), {
      "rpc4next.config.json": config,
      src: { app: { api: { "route.ts": "export const GET = () => new Response();" } } },
    });
    expect(handleInitCommand({}, logger)).toBe(0);
    expect(fs.readFileSync("rpc4next.config.json", "utf8")).toBe(config);
    expect(fs.existsSync("src/app/api/route-contract.ts")).toBe(false);
    expect(fs.readFileSync("types/api.ts", "utf8")).toContain('"api"');
  });

  it.each([{}, { force: true }, { dryRun: true }])(
    "rejects config/layout conflicts before writing with %j",
    (options) => {
      const config = '{"baseDir":"app"}';
      writeTree(process.cwd(), {
        "rpc4next.config.json": config,
        src: { app: { "page.tsx": "export default function Page() { return null; }" } },
      });
      expect(handleInitCommand(options, logger)).toBe(1);
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("conflicts with App Router directory src/app"),
      );
      expect(fs.readFileSync("rpc4next.config.json", "utf8")).toBe(config);
      expect(fs.existsSync("app")).toBe(false);
      expect(fs.existsSync("src/app/_rpc")).toBe(false);
      expect(fs.existsSync("src/lib")).toBe(false);
    },
  );

  it.each([
    "invalid json",
    '{"baseDir":42}',
    "{}",
    '{"baseDir":"src/app","outputPath":"types/api.ts","paramsFile":"../route.ts"}',
    '{"baseDir":"src/app","outputPath":"types/api.ts","paramsFile":"page.tsx"}',
    '{"baseDir":"src/app","outputPath":"../outside.ts"}',
    '{"baseDir":"src/app","outputPath":"app/types.ts"}',
    '{"baseDir":"src/app","outputPath":"types/api.ts","testManifestOutputPath":"app/rpc-manifest.ts"}',
    '{"baseDir":"src/app","outputPath":"src/lib/rpc-client.ts"}',
    '{"baseDir":"src/app","outputPath":"types/api.ts","testManifestOutputPath":"types/api.ts"}',
  ])("rejects invalid config before writing: %s", (config) => {
    writeTree(process.cwd(), { "rpc4next.config.json": config, src: { app: {} } });
    expect(handleInitCommand({ force: true }, logger)).toBe(1);
    expect(fs.readFileSync("rpc4next.config.json", "utf8")).toBe(config);
    expect(fs.readdirSync("src")).toEqual(["app"]);
    expect(fs.readdirSync("src/app")).toEqual([]);
    expect(fs.existsSync("app")).toBe(false);
  });

  describe.each([{}, { force: true }, { dryRun: true }])(
    "generation target preflight %j",
    (options) => {
      it.each(["outputPath", "testManifestOutputPath"])(
        "rejects %s below a two-dot child of root app before writing",
        (field) => {
          const target = "app/..generated/rpc.ts";
          const config = JSON.stringify({
            baseDir: "src/app",
            outputPath: "types/api.ts",
            [field]: target,
          });
          writeTree(process.cwd(), { "rpc4next.config.json": config, src: { app: {} } });

          expect(handleInitCommand(options, logger)).toBe(1);
          expect(logger.error).toHaveBeenCalledWith(
            `Failed to initialize rpc4next: Init target ${target} would create a root app and hide src/app.`,
          );
          expect(fs.readFileSync("rpc4next.config.json", "utf8")).toBe(config);
          expect(fs.existsSync("app")).toBe(false);
          expect(fs.readdirSync("src/app")).toEqual([]);
          expect(fs.existsSync("src/lib")).toBe(false);
          expect(fs.existsSync("types")).toBe(false);
        },
      );

      it.each([
        { outputPath: "src/app/api/rpc-contract.ts", paramsFile: "rpc-contract.ts" },
        {
          outputPath: "types/api.ts",
          paramsFile: "rpc-contract.ts",
          testManifestOutputPath: "src/app/api/rpc-contract.ts",
        },
        { outputPath: "src" },
        { outputPath: "blocked/rpc.ts" },
        { outputPath: "src/lib" },
        { outputPath: "types/api.ts", testManifestOutputPath: "types/api.ts/nested.ts" },
      ])("rejects invalid targets without any writes: %j", (settings) => {
        readNextRouteTable.mockReturnValue(
          routeTable(process.cwd(), [{ pathname: "/api", file: "src/app/api/route.ts" }]),
        );
        writeTree(process.cwd(), {
          "rpc4next.config.json": JSON.stringify({ baseDir: "src/app", ...settings }),
          blocked: "existing file\n",
          src: { app: { api: { "route.ts": "export const GET = () => new Response();" } } },
        });
        const snapshot = () =>
          Object.fromEntries(
            fs
              .readdirSync(process.cwd(), { recursive: true })
              .map((entry) => [
                entry,
                fs.statSync(entry).isFile() ? fs.readFileSync(entry, "utf8") : null,
              ]),
          );
        const before = snapshot();

        expect(handleInitCommand(options, logger)).toBe(1);
        expect(logger.error).toHaveBeenCalledWith(
          expect.stringMatching(/collision|must be a file|not a directory/),
        );
        expect(snapshot()).toEqual(before);
      });
    },
  );
});
