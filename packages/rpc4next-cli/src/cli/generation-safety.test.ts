import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routeTable } from "../test-helpers/route-table.js";
import { cleanupTempDir, makeTempDir, writeTree } from "../test-helpers/tmp-dir.js";
import { handleCli } from "./cli-handler.js";
import { ROUTE_CONTRACT_GENERATED_MARKER } from "./core/generate-path-structure.js";
import { toPosixPath } from "./core/path-utils.js";
import { checkGenerated, generate } from "./generator.js";

const readNextRouteTable = vi.hoisted(() =>
  vi.fn<(...args: unknown[]) => ReturnType<typeof routeTable>>(),
);
vi.mock("./core/next-route-table.js", () => ({ readNextRouteTable }));

describe("generation target safety", () => {
  let tmpDir: string;
  const logger = {
    info: vi.fn<(...args: unknown[]) => void>(),
    success: vi.fn<(...args: unknown[]) => void>(),
    error: vi.fn<(...args: unknown[]) => void>(),
  };
  const generated = `${ROUTE_CONTRACT_GENERATED_MARKER}\nstale`;
  const route = "export const GET = () => Response.json({ ok: true });";
  const snapshot = () =>
    fs
      .readdirSync(tmpDir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const filePath = path.join(entry.parentPath, entry.name);

        return [path.relative(tmpDir, filePath), fs.readFileSync(filePath, "utf8")];
      })
      .sort(([left], [right]) => left!.localeCompare(right!));

  beforeEach(() => {
    tmpDir = makeTempDir();
    vi.spyOn(process, "cwd").mockReturnValue(tmpDir);
    vi.clearAllMocks();
    readNextRouteTable.mockReturnValue(
      routeTable(
        path.join(tmpDir, "app"),
        ["a", "b", "c"].map((name) => ({ pathname: `/${name}`, file: `${name}/route.ts` })),
      ),
    );
    writeTree(tmpDir, {
      app: {
        a: { "route.ts": route, "contract.ts": generated },
        b: { "route.ts": route },
        c: { "route.ts": route },
        stale: { "contract.ts": generated },
      },
      "rpc.ts": generated,
      "rpc-test-manifest.ts": generated,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanupTempDir(tmpDir);
  });

  it.each(["linked", "linked/nested/routes.ts"])(
    "rejects unresolved links in %s before writing any output",
    (manifest) => {
      fs.symlinkSync(path.join(tmpDir, "missing"), path.join(tmpDir, "linked"), "junction");
      const write = vi.spyOn(fs, "writeFileSync");

      expect(handleCli("app", "rpc.ts", { testManifestOutputPath: manifest }, logger)).toBe(1);
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("unresolved symbolic link"),
      );
      expect(write).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, "test/generated/routes.ts"])(
    "creates missing nested output parents with manifest %s",
    (testManifestOutputPath) => {
      const output = "src/new-rpc-output/nested/rpc.ts";
      const parent = path.join(tmpDir, "src");
      const options = { testManifestOutputPath };
      const manifest = path.join(
        tmpDir,
        testManifestOutputPath ?? "src/new-rpc-output/nested/rpc-test-manifest.ts",
      );
      const mkdirSpy = vi.spyOn(fs, "mkdirSync");
      const writeSpy = vi.spyOn(fs, "writeFileSync");

      expect(handleCli("app", output, { ...options, check: true }, logger)).toBe(1);
      expect(fs.existsSync(parent)).toBe(false);
      expect(mkdirSpy).not.toHaveBeenCalled();
      expect(writeSpy).not.toHaveBeenCalled();

      expect(handleCli("app", output, options, logger)).toBe(0);
      expect(fs.readFileSync(path.join(tmpDir, output), "utf8")).toContain("PathStructure");
      expect(fs.readFileSync(manifest, "utf8")).toContain("testRoutes");

      mkdirSpy.mockClear();
      writeSpy.mockClear();
      expect(handleCli("app", output, options, logger)).toBe(0);
      expect(handleCli("app", output, { ...options, check: true }, logger)).toBe(0);
      expect(mkdirSpy).not.toHaveBeenCalled();
      expect(writeSpy).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["out/rpc.ts", "out/rpc.ts/routes.ts"],
    ["out/routes.ts/rpc.ts", "out/routes.ts"],
  ])(
    "rejects overlapping targets %s and %s before touching contracts",
    (output, testManifestOutputPath) => {
      const before = snapshot();
      expect(
        handleCli("app", output, { paramsFile: "contract.ts", testManifestOutputPath }, logger),
      ).toBe(1);
      expect(snapshot()).toEqual(before);
      expect(fs.existsSync(path.join(tmpDir, "out"))).toBe(false);
    },
  );

  it.each(["routes.ts", "routes.ts/nested.ts"])(
    "rejects unresolved links in %s before writing any output",
    (testManifestOutputPath) => {
      const output = path.join(tmpDir, "pending.ts");
      const link = path.join(tmpDir, "routes.ts");
      fs.symlinkSync(output, link, process.platform === "win32" ? "junction" : "file");
      const before = snapshot();

      expect(
        handleCli(
          "app",
          "pending.ts",
          { paramsFile: "contract.ts", testManifestOutputPath },
          logger,
        ),
      ).toBe(1);
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("unresolved symbolic link"),
      );
      expect(fs.existsSync(output)).toBe(false);
      expect(snapshot()).toEqual(before);
    },
  );

  it("resolves directory aliases before checking target ancestors", () => {
    const out = path.join(tmpDir, "out");
    fs.mkdirSync(out);
    fs.symlinkSync(out, path.join(tmpDir, "alias"), "junction");
    const before = snapshot();
    const options = { paramsFile: "contract.ts", testManifestOutputPath: "alias/rpc.ts/routes.ts" };

    expect(handleCli("app", "out/rpc.ts", options, logger)).toBe(1);
    expect(snapshot()).toEqual(before);
  });

  it("rejects an existing file in a missing manifest directory chain before writing", () => {
    writeTree(tmpDir, { blocked: "handwritten" });
    const before = snapshot();
    const options = {
      paramsFile: "contract.ts",
      testManifestOutputPath: "blocked/nested/routes.ts",
    };

    expect(handleCli("app", "rpc.ts", options, logger)).toBe(1);
    expect(snapshot()).toEqual(before);
  });

  it("does not create output parents when target validation fails", () => {
    writeTree(tmpDir, { app: { c: { "contract.ts": "handwritten contract" } } });
    const mkdirSpy = vi.spyOn(fs, "mkdirSync");

    expect(handleCli("app", "src/new-output/rpc.ts", { paramsFile: "contract.ts" }, logger)).toBe(
      1,
    );
    expect(fs.existsSync(path.join(tmpDir, "src"))).toBe(false);
    expect(mkdirSpy).not.toHaveBeenCalled();
  });

  it.each([false, true])("rejects reserved params filenames (check=%s)", (check) => {
    for (const paramsFile of ["route.ts", "page.tsx", "layout.js", "robots.ts"]) {
      writeTree(tmpDir, { app: { a: { [paramsFile]: "handwritten implementation" } } });
      const before = snapshot();

      expect(handleCli("app", "rpc.ts", { paramsFile, check }, logger)).toBe(1);
      expect(logger.error).toHaveBeenLastCalledWith(
        expect.stringContaining(
          `${path.join(tmpDir, "app", paramsFile)}: Next.js reserved filename`,
        ),
      );
      expect(snapshot()).toEqual(before);
    }
  });

  it.each(["icon1.ts", "icon12.ts"])("rejects reserved output filename %s", (output) => {
    const before = snapshot();

    expect(handleCli("app", output, {}, logger)).toBe(1);
    expect(logger.error).toHaveBeenLastCalledWith(
      expect.stringContaining("Next.js reserved filename"),
    );
    expect(snapshot()).toEqual(before);
  });

  it.each(["myroute.ts", "route.ts.backup", "robots.ts.backup", "icon-custom.ts"])(
    "allows non-reserved output filename %s",
    (output) => {
      expect(handleCli("app", output, {}, logger)).toBe(0);
      expect(fs.existsSync(path.join(tmpDir, output))).toBe(true);
    },
  );

  it.each([false, true])("preserves every file on a later route collision (check=%s)", (check) => {
    writeTree(tmpDir, { app: { c: { "contract.ts": "handwritten contract" } } });
    const before = snapshot();
    const writeSpy = vi.spyOn(fs, "writeFileSync");

    expect(handleCli("app", "rpc.ts", { paramsFile: "contract.ts", check }, logger)).toBe(1);
    expect(logger.error).toHaveBeenLastCalledWith(
      expect.stringContaining(
        `${path.join(tmpDir, "app", "c", "contract.ts")}: existing file lacks the exact rpc4next generated marker on the first line`,
      ),
    );
    expect(snapshot()).toEqual(before);
    expect(writeSpy).not.toHaveBeenCalled();
  });

  it.each(["rpc.ts", "rpc-test-manifest.ts"])("protects handwritten output %s", (fileName) => {
    writeTree(tmpDir, { [fileName]: "handwritten output" });
    const before = snapshot();

    expect(handleCli("app", "rpc.ts", { paramsFile: "contract.ts" }, logger)).toBe(1);
    expect(logger.error).toHaveBeenLastCalledWith(
      expect.stringContaining(
        `${toPosixPath(path.join(tmpDir, fileName))}: existing file lacks the exact rpc4next generated marker on the first line`,
      ),
    );
    expect(snapshot()).toEqual(before);
  });

  it.each([false, true])(
    "rejects duplicate generation targets before writing (check=%s)",
    (check) => {
      const before = snapshot();
      expect(
        handleCli(
          "app",
          "rpc.ts",
          {
            paramsFile: "contract.ts",
            testManifestOutputPath: path.join(tmpDir, "app", "a", "contract.ts"),
            check,
          },
          logger,
        ),
      ).toBe(1);
      expect(logger.error).toHaveBeenLastCalledWith(
        expect.stringContaining("duplicate output path"),
      );
      expect(snapshot()).toEqual(before);
    },
  );

  it.skipIf(process.platform !== "win32")(
    "rejects generation targets that differ only in case on Windows",
    () => {
      const before = snapshot();

      expect(handleCli("app", "app/a/CONTRACT.ts", { paramsFile: "contract.ts" }, logger)).toBe(1);
      expect(logger.error).toHaveBeenLastCalledWith(
        expect.stringContaining("duplicate output path"),
      );
      expect(snapshot()).toEqual(before);
    },
  );

  it("creates new files, updates marked files, and passes check without writes", () => {
    expect(handleCli("app", "rpc.ts", { paramsFile: "contract.ts" }, logger)).toBe(0);
    for (const name of ["a", "b", "c"]) {
      const content = fs.readFileSync(path.join(tmpDir, "app", name, "contract.ts"), "utf8");
      expect(content).toContain(ROUTE_CONTRACT_GENERATED_MARKER);
      expect(content).not.toBe(generated);
      expect(fs.readFileSync(path.join(tmpDir, "app", name, "route.ts"), "utf8")).toBe(route);
    }
    const before = snapshot();
    const writeSpy = vi.spyOn(fs, "writeFileSync");
    expect(handleCli("app", "rpc.ts", { paramsFile: "contract.ts" }, logger)).toBe(0);
    expect(writeSpy).not.toHaveBeenCalled();
    expect(handleCli("app", "rpc.ts", { paramsFile: "contract.ts", check: true }, logger)).toBe(0);
    expect(writeSpy).not.toHaveBeenCalled();
    expect(snapshot()).toEqual(before);
  });

  describe.each([
    ["rpc.ts", "rpc-test-manifest.ts", undefined],
    ["rpc.ts", "custom-manifest.ts", "custom-manifest.ts"],
    ["rpc.ts", "app/a/contract.ts", undefined],
    ["rpc-test-manifest.ts", "app/a/contract.ts", undefined],
    ["app/a/contract.ts", "app/b/contract.ts", undefined],
  ] as const)("hardlink aliases %s and %s", (left, right, manifest) => {
    const options = {
      paramsFile: "contract.ts",
      ...(manifest ? { testManifestOutputPath: manifest } : {}),
    };

    const linkTargets = () => {
      const source = path.join(tmpDir, left);
      const target = path.join(tmpDir, right);
      if (fs.existsSync(target)) fs.unlinkSync(target);
      fs.linkSync(source, target);
      const a = fs.statSync(source, { bigint: true });
      const b = fs.statSync(target, { bigint: true });
      expect([a.dev, a.ino]).toEqual([b.dev, b.ino]);
    };

    it.each([false, true])("rejects before any mutation (check=%s)", (check) => {
      linkTargets();
      const before = snapshot();
      const writeSpy = vi.spyOn(fs, "writeFileSync");
      const removeSpy = vi.spyOn(fs, "rmSync");
      expect(handleCli("app", "rpc.ts", { ...options, check }, logger)).toBe(1);
      expect(logger.error).toHaveBeenLastCalledWith(expect.stringContaining("same file as"));
      expect(snapshot()).toEqual(before);
      expect(writeSpy).not.toHaveBeenCalled();
      expect(removeSpy).not.toHaveBeenCalled();
    });

    it.each([generate, checkGenerated])("protects direct generator calls", (run) => {
      linkTargets();
      const before = snapshot();
      expect(() =>
        run({
          baseDir: path.join(tmpDir, "app"),
          outputPath: path.join(tmpDir, "rpc.ts"),
          paramsFileName: options.paramsFile,
          ...(manifest ? { testManifestOutputPath: path.join(tmpDir, manifest) } : {}),
          logger,
        }),
      ).toThrow("same file as");
      expect(snapshot()).toEqual(before);
    });
  });

  it.each([
    `export const marker = "${ROUTE_CONTRACT_GENERATED_MARKER}";`,
    `// handwritten\n${ROUTE_CONTRACT_GENERATED_MARKER}`,
    `${ROUTE_CONTRACT_GENERATED_MARKER} example`,
  ])("protects handwritten active and stale contracts containing %s", (content) => {
    const contract = { "contract.ts": content };
    writeTree(tmpDir, { app: { a: contract, stale: contract } });
    const before = snapshot();
    const options = { paramsFile: "contract.ts" };

    expect(handleCli("app", "rpc.ts", options, logger)).toBe(1);
    expect(snapshot()).toEqual(before);

    writeTree(tmpDir, { app: { a: { "contract.ts": generated } } });
    expect(handleCli("app", "rpc.ts", options, logger)).toBe(0);
    expect(fs.readFileSync(path.join(tmpDir, "app/stale/contract.ts"), "utf8")).toBe(content);
  });

  it("recognizes generated headers with a BOM and CRLF", () => {
    const content = `\uFEFF${ROUTE_CONTRACT_GENERATED_MARKER}\r\nstale`;
    writeTree(tmpDir, { "rpc.ts": content, app: { stale: { "contract.ts": content } } });

    expect(handleCli("app", "rpc.ts", { paramsFile: "contract.ts" }, logger)).toBe(0);
    expect(fs.existsSync(path.join(tmpDir, "app/stale/contract.ts"))).toBe(false);
  });

  it("preserves generated files with a different name during stale contract cleanup", () => {
    writeTree(tmpDir, { app: { stale: { "other.ts": generated } } });
    const otherFile = path.join(tmpDir, "app", "stale", "other.ts");
    const staleContract = path.join(tmpDir, "app", "stale", "contract.ts");

    expect(handleCli("app", "rpc.ts", { paramsFile: "contract.ts" }, logger)).toBe(0);

    expect(fs.existsSync(staleContract)).toBe(false);
    expect(fs.readFileSync(otherFile, "utf8")).toBe(generated);
  });

  it.each([
    ["app/_generated/route-contract.ts", "route-contract.ts", undefined],
    ["rpc.ts", "route-contract.ts", "app/_generated/route-contract.ts"],
    ["app/_generated/rpc.ts", "rpc-test-manifest.ts", undefined],
    ...(process.platform === "win32"
      ? [["app/_GENERATED/route-contract.ts", "route-contract.ts", undefined] as const]
      : []),
  ] as const)(
    "protects all current targets (output=%s, params=%s, manifest=%s)",
    (output, paramsFile, testManifestOutputPath) => {
      writeTree(tmpDir, {
        app: {
          _generated: {},
          obsolete: { [paramsFile]: generated },
          handwritten: { [paramsFile]: "handwritten contract" },
        },
      });
      const options = {
        paramsFile,
        ...(testManifestOutputPath ? { testManifestOutputPath } : {}),
      };
      const staleFile = path.join(tmpDir, "app", "obsolete", paramsFile);
      const handwrittenFile = path.join(tmpDir, "app", "handwritten", paramsFile);

      expect(handleCli("app", output, options, logger)).toBe(0);
      expect(fs.readFileSync(path.join(tmpDir, output), "utf8")).toContain(
        "export type PathStructure",
      );
      expect(fs.existsSync(staleFile)).toBe(false);
      expect(fs.readFileSync(handwrittenFile, "utf8")).toBe("handwritten contract");
      const before = snapshot();
      const writeSpy = vi.spyOn(fs, "writeFileSync");
      const removeSpy = vi.spyOn(fs, "rmSync");

      expect(handleCli("app", output, options, logger)).toBe(0);
      expect(handleCli("app", output, { ...options, check: true }, logger)).toBe(0);
      expect(writeSpy).not.toHaveBeenCalled();
      expect(removeSpy).not.toHaveBeenCalled();
      expect(snapshot()).toEqual(before);

      writeTree(tmpDir, { app: { obsolete: { [paramsFile]: generated } } });
      const beforeCheck = snapshot();
      expect(handleCli("app", output, { ...options, check: true }, logger)).toBe(1);
      expect(logger.error).toHaveBeenLastCalledWith(
        `Generated params file should be removed: ${path.relative(tmpDir, staleFile)}`,
      );
      expect(snapshot()).toEqual(beforeCheck);
    },
  );

  it("detects a route added between consecutive checks", () => {
    const options = {
      baseDir: path.join(tmpDir, "app"),
      outputPath: path.join(tmpDir, "rpc.ts"),
      paramsFileName: "contract.ts",
      logger,
    };
    generate(options);
    expect(checkGenerated(options)).toBe(true);

    writeTree(tmpDir, { app: { added: { "route.ts": route } } });
    readNextRouteTable.mockReturnValue(
      routeTable(
        path.join(tmpDir, "app"),
        ["a", "b", "c", "added"].map((name) => ({
          pathname: `/${name}`,
          file: `${name}/route.ts`,
        })),
      ),
    );

    expect(checkGenerated(options)).toBe(false);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("is stale"));
  });

  it("preserves route directory names containing a TypeScript extension in imports", () => {
    writeTree(tmpDir, { app: { "version.ts": { "route.ts": route } } });
    readNextRouteTable.mockReturnValue(
      routeTable(
        path.join(tmpDir, "app"),
        ["a", "b", "c", "version.ts"].map((name) => ({
          pathname: `/${name}`,
          file: `${name}/route.ts`,
        })),
      ),
    );

    expect(handleCli("app", "rpc.ts", {}, logger)).toBe(0);
    expect(fs.readFileSync(path.join(tmpDir, "rpc-test-manifest.ts"), "utf8")).toContain(
      "./app/version.ts/route",
    );
  });

  it("preserves the output extension in the derived test manifest", () => {
    expect(handleCli("app", "rpc.mts", {}, logger)).toBe(0);

    const manifest = path.join(tmpDir, "rpc-test-manifest.mts");
    expect(fs.readFileSync(manifest, "utf8")).toContain(ROUTE_CONTRACT_GENERATED_MARKER);
    expect(handleCli("app", "rpc.mts", { check: true }, logger)).toBe(0);
  });

  it("uses a TypeScript manifest extension when the output has none", () => {
    expect(handleCli("app", "rpc", {}, logger)).toBe(0);

    const manifest = path.join(tmpDir, "rpc-test-manifest.ts");
    const content = fs.readFileSync(manifest, "utf8");
    expect(content).toContain(ROUTE_CONTRACT_GENERATED_MARKER);
    expect(content).not.toBe(generated);
    expect(handleCli("app", "rpc", { check: true }, logger)).toBe(0);
  });

  it.each([generate, checkGenerated])(
    "protects direct generator calls from reserved filenames",
    (run) => {
      const before = snapshot();
      expect(() =>
        run({
          baseDir: path.join(tmpDir, "app"),
          outputPath: path.join(tmpDir, "rpc.ts"),
          paramsFileName: "route.ts",
          logger,
        }),
      ).toThrow("Next.js reserved filename");
      expect(snapshot()).toEqual(before);
    },
  );

  it.each([generate, checkGenerated])(
    "rejects reserved params filenames even when no routes exist",
    (run) => {
      const emptyApp = path.join(tmpDir, "empty-app");
      fs.mkdirSync(emptyApp);
      const before = snapshot();

      expect(() =>
        run({
          baseDir: emptyApp,
          outputPath: path.join(tmpDir, "rpc.ts"),
          paramsFileName: "route.ts",
          logger,
        }),
      ).toThrow("Next.js reserved filename");
      expect(snapshot()).toEqual(before);
    },
  );
});
