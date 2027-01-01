import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { cleanupTempDir, makeTempDir, writeTree } from "../test-helpers/tmp-dir.js";
import { getConfigPath, loadCliConfig } from "./config.js";

describe("loadCliConfig", () => {
  let cwd: string;

  beforeEach(() => {
    cwd = makeTempDir("rpc4next-config-");
  });

  afterEach(() => cleanupTempDir(cwd));

  const writeConfig = (value: unknown) => {
    writeTree(cwd, { "rpc4next.config.json": JSON.stringify(value) });
  };

  it("returns an empty object when the config file does not exist", () => {
    expect(loadCliConfig(cwd)).toEqual({});
  });

  it("loads generation and Next.js metadata settings", () => {
    const config = {
      baseDir: "app",
      outputPath: "src/generated/rpc.ts",
      paramsFile: "params.ts",
      testManifestOutputPath: "test/generated/rpc-test-manifest.ts",
      nextTypesDir: "build/types",
      pageSources: { "/photo/[id]": "photo/[id]/page.tsx" },
    };
    writeConfig(config);

    expect(loadCliConfig(cwd)).toEqual(config);
  });

  it("loads partial config values when paramsFile is omitted", () => {
    const config = { baseDir: "app", outputPath: "src/generated/rpc.ts" };
    writeConfig(config);

    expect(loadCliConfig(cwd)).toEqual(config);
  });

  it("identifies the config file in JSON syntax errors", () => {
    writeTree(cwd, { "rpc4next.config.json": '{"baseDir":' });

    expect(() => loadCliConfig(cwd)).toThrow("Invalid JSON in rpc4next.config.json:");
  });

  it.each(["[]", "null", "true", "false", "42", '"app"'])(
    "rejects non-object JSON: %s",
    (source) => {
      writeTree(cwd, { "rpc4next.config.json": source });

      expect(() => loadCliConfig(cwd)).toThrow("rpc4next.config.json must contain a JSON object.");
    },
  );

  it.each(["baseDir", "outputPath", "paramsFile", "testManifestOutputPath", "nextTypesDir"])(
    "distinguishes invalid types from empty strings for %s",
    (field) => {
      writeConfig({ [field]: 1 });
      expect(() => loadCliConfig(cwd)).toThrow(
        `rpc4next.config.json field "${field}" must be a string.`,
      );

      writeConfig({ [field]: "" });
      expect(() => loadCliConfig(cwd)).toThrow(
        `rpc4next.config.json field "${field}" must be a non-empty string.`,
      );
    },
  );

  it.each([null, true, { photo: "page.tsx" }, { "/photo": "" }])(
    "rejects invalid pageSources: %j",
    (pageSources) => {
      writeConfig({ pageSources });
      expect(() => loadCliConfig(cwd)).toThrow(
        'rpc4next.config.json field "pageSources" must map URL paths to source files.',
      );
    },
  );

  it("builds the config path from cwd", () => {
    expect(getConfigPath("/work/demo")).toBe(path.join("/work/demo", "rpc4next.config.json"));
  });
});
