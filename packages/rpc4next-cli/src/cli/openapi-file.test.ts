import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cleanupTempDir, makeTempDir, writeTree } from "../test-helpers/tmp-dir.js";
import { resolveOpenApiOutput, saveOpenApiDocument } from "./openapi-file.js";
import { exportOpenApi } from "./openapi.js";

const document = {
  openapi: "3.1.0",
  info: { title: "Example", version: "1" },
  paths: {},
  "x-rpc4next": true,
};
const raw = JSON.stringify(document);
const filename = "openapi.json";

describe("OpenAPI output", () => {
  const original = process.cwd();
  let root: string;

  beforeEach(() => {
    root = makeTempDir();
    writeTree(root, { docs: {} });
    process.chdir(root);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    process.chdir(original);
    cleanupTempDir(root);
  });

  it("writes normalized JSON and checks exact bytes without modifying stale files", () => {
    const output = resolveOpenApiOutput("docs/api.openapi.json");
    expect(output).toBe(path.resolve("docs/api.openapi.json"));
    expect(() => saveOpenApiDocument(output, raw, true)).toThrow(/missing or stale/);
    expect(fs.existsSync(output)).toBe(false);
    saveOpenApiDocument(output, raw, false);
    expect(fs.readFileSync(output, "utf8")).toBe(JSON.stringify(document, null, 2) + "\n");
    saveOpenApiDocument(output, raw, true);

    fs.writeFileSync(output, raw);
    expect(() => saveOpenApiDocument(output, raw, true)).toThrow(/missing or stale/);
    expect(fs.readFileSync(output, "utf8")).toBe(raw);
    saveOpenApiDocument(output, raw, false);
    expect(fs.readFileSync(output, "utf8")).toBe(JSON.stringify(document, null, 2) + "\n");
  });

  it("only accepts legacy diagnostics for migration and never republishes them", () => {
    const legacy = JSON.stringify({
      ...document,
      "x-rpc4next": undefined,
      "x-coverage": { excluded: ["/private"], incomplete: [] },
    });
    expect(() => saveOpenApiDocument(filename, legacy, false)).toThrow(/Expected an rpc4next/);
    fs.writeFileSync(filename, legacy);
    expect(() => saveOpenApiDocument(filename, raw, true)).toThrow(/missing or stale/);
    expect(fs.readFileSync(filename, "utf8")).toBe(legacy);
    saveOpenApiDocument(filename, raw, false);
    expect(JSON.parse(fs.readFileSync(filename, "utf8"))).toEqual(document);
  });

  it.each(["../openapi.json", "package.json", "myopenapi.json", "missing/openapi.json"])(
    "rejects unsafe output %s",
    (target) => {
      expect(() => resolveOpenApiOutput(target)).toThrow(
        /Output must be|existing output directory/,
      );
    },
  );

  it("refuses symlinked directories, non-files and hard-linked destinations", () => {
    fs.symlinkSync(path.resolve("docs"), "alias", "junction");
    expect(() => resolveOpenApiOutput("alias/openapi.json")).toThrow(/symlinks/);
    fs.mkdirSync("docs/openapi.json");
    expect(() => resolveOpenApiOutput("docs/openapi.json")).toThrow(/regular/);
    fs.writeFileSync("other.json", raw);
    fs.linkSync("other.json", filename);
    expect(() => resolveOpenApiOutput(filename)).toThrow(/regular/);
  });

  it.each([
    "invalid JSON",
    JSON.stringify({ ...document, openapi: "3.0.3" }),
    JSON.stringify({ ...document, paths: [] }),
    JSON.stringify({ ...document, "x-rpc4next": undefined }),
    JSON.stringify({ ...document, "x-coverage": { excluded: [1], incomplete: [] } }),
  ])("rejects malformed generator output and preserves unrelated files (%#)", (invalid) => {
    const output = resolveOpenApiOutput(filename);
    expect(() => saveOpenApiDocument(output, invalid, false)).toThrow(
      /Invalid JSON|Expected an rpc4next/,
    );
    expect(fs.existsSync(output)).toBe(false);
    fs.writeFileSync(output, invalid);
    expect(() => resolveOpenApiOutput(filename)).toThrow(/Invalid JSON|Expected an rpc4next/);
    expect(() => saveOpenApiDocument(output, raw, false)).toThrow(
      /Invalid JSON|Expected an rpc4next/,
    );
    expect(fs.readFileSync(output, "utf8")).toBe(invalid);
  });

  it("requires a fresh export, cleans up and restores the application environment", async () => {
    vi.stubEnv("RPC4NEXT_OPENAPI_OUTPUT", "previous");
    let temporary = "";
    const prepare = async () => {
      temporary = process.env.RPC4NEXT_OPENAPI_OUTPUT ?? "";
      fs.writeFileSync(temporary, raw);
    };
    await exportOpenApi(filename, false, prepare);
    expect(fs.existsSync(temporary)).toBe(false);
    expect(process.env.RPC4NEXT_OPENAPI_OUTPUT).toBe("previous");
    await expect(exportOpenApi(filename, true, async () => {})).rejects.toThrow(
      /instrumentation.ts/,
    );
    await expect(
      exportOpenApi(filename, false, async () => {
        await prepare();
        throw new Error("startup failed");
      }),
    ).rejects.toThrow("startup failed");
    expect(fs.existsSync(temporary)).toBe(false);
    expect(process.env.RPC4NEXT_OPENAPI_OUTPUT).toBe("previous");
  });

  it("preserves the previous document and removes temporary output if publication fails", () => {
    fs.writeFileSync(filename, raw);
    vi.spyOn(fs, "renameSync").mockImplementationOnce(() => {
      throw new Error("rename failed");
    });
    expect(() => saveOpenApiDocument(filename, raw, false)).toThrow("rename failed");
    expect(fs.readFileSync(filename, "utf8")).toBe(raw);
    expect(fs.readdirSync(".").sort()).toEqual(["docs", filename]);
  });
});
