import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { handleCli } from "./cli-handler.js";
import * as generatorModule from "./generator.js";
import type { CliOptions, Logger } from "./types.js";
import * as watcherModule from "./watcher.js";

vi.mock("./generator.js", () => ({
  checkGenerated: vi.fn<(...args: unknown[]) => unknown>(),
  generate: vi.fn<(...args: unknown[]) => unknown>(),
}));

vi.mock("./watcher.js", () => ({
  setupWatcher: vi.fn<(...args: unknown[]) => unknown>(),
}));

describe("handleCli", () => {
  const baseDir = "./testDir";
  const outputPath = "./outputDir";
  let logger: Logger;

  beforeEach(() => {
    vi.clearAllMocks();
    logger = {
      error: vi.fn<(...args: unknown[]) => void>(),
      info: vi.fn<(...args: unknown[]) => void>(),
      success: vi.fn<(...args: unknown[]) => void>(),
    };
  });

  it("should return 1 if paramsFile is provided but is not a string", () => {
    const options: CliOptions = { paramsFile: true as unknown as string };
    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(1);
    expect(logger.error).toHaveBeenCalledWith("Error: --params-file requires a filename.");
    expect(generatorModule.generate).not.toHaveBeenCalled();
  });

  it("should call generate with resolved paths", () => {
    const options: CliOptions = { paramsFile: "params.json" };

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(0);
    expect(generatorModule.generate).toHaveBeenCalledWith({
      baseDir: expect.stringContaining("/testDir"),
      outputPath: expect.stringContaining("/outputDir"),
      paramsFileName: "params.json",
      logger,
    });
  });

  it("should call generate with custom test manifest path", () => {
    const options: CliOptions = {
      paramsFile: "params.json",
      testManifestOutputPath: "test/generated/rpc-test-manifest.ts",
    };

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(0);
    expect(generatorModule.generate).toHaveBeenCalledWith({
      baseDir: expect.stringContaining("/testDir"),
      outputPath: expect.stringContaining("/outputDir"),
      paramsFileName: "params.json",
      testManifestOutputPath: expect.stringContaining("/test/generated/rpc-test-manifest.ts"),
      logger,
    });
  });

  describe.each([false, true])("two-dot child paths with check=%s", (check) => {
    it.each([
      { baseDir: "..app", outputPath: "generated/rpc.ts" },
      { baseDir, outputPath: "..generated/rpc.ts" },
      {
        baseDir,
        outputPath: "generated/rpc.ts",
        testManifestOutputPath: "..manifests/rpc.ts",
      },
    ])("accepts valid child paths: %j", (paths) => {
      const options: CliOptions = { check, testManifestOutputPath: paths.testManifestOutputPath };
      vi.mocked(generatorModule.checkGenerated).mockReturnValue(true);

      expect(handleCli(paths.baseDir, paths.outputPath, options, logger)).toBe(0);
      const handler = check ? generatorModule.checkGenerated : generatorModule.generate;
      expect(handler).toHaveBeenCalledWith({
        baseDir: path.resolve(paths.baseDir).replace(/\\/g, "/"),
        outputPath: path.resolve(paths.outputPath).replace(/\\/g, "/"),
        paramsFileName: null,
        ...(paths.testManifestOutputPath
          ? {
              testManifestOutputPath: path
                .resolve(paths.testManifestOutputPath)
                .replace(/\\/g, "/"),
            }
          : {}),
        logger,
      });
      expect(logger.error).not.toHaveBeenCalled();
    });
  });

  it("should call checkGenerated with resolved paths when check option is true", () => {
    const options: CliOptions = { paramsFile: "params.json", check: true };
    vi.mocked(generatorModule.checkGenerated).mockReturnValue(true);

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(0);
    expect(generatorModule.checkGenerated).toHaveBeenCalledWith({
      baseDir: expect.stringContaining("/testDir"),
      outputPath: expect.stringContaining("/outputDir"),
      paramsFileName: "params.json",
      logger,
    });
    expect(generatorModule.generate).not.toHaveBeenCalled();
  });

  it("should call checkGenerated with custom test manifest path", () => {
    const options: CliOptions = {
      check: true,
      testManifestOutputPath: "test/generated/rpc-test-manifest.ts",
    };
    vi.mocked(generatorModule.checkGenerated).mockReturnValue(true);

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(0);
    expect(generatorModule.checkGenerated).toHaveBeenCalledWith({
      baseDir: expect.stringContaining("/testDir"),
      outputPath: expect.stringContaining("/outputDir"),
      paramsFileName: null,
      testManifestOutputPath: expect.stringContaining("/test/generated/rpc-test-manifest.ts"),
      logger,
    });
  });

  it("should return 1 when checkGenerated reports stale files", () => {
    const options: CliOptions = { check: true };
    vi.mocked(generatorModule.checkGenerated).mockReturnValue(false);

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(1);
  });

  it.each([
    [new Error("scan failed"), "Failed to check generated files: scan failed"],
    ["unavailable", "Unknown error occurred during check: unavailable"],
  ] as const)("reports a check failure without attempting generation: %s", (failure, message) => {
    vi.mocked(generatorModule.checkGenerated).mockImplementationOnce(() => {
      throw failure;
    });

    expect(handleCli(baseDir, outputPath, { check: true }, logger)).toBe(1);
    expect(logger.error).toHaveBeenCalledWith(message);
    expect(generatorModule.generate).not.toHaveBeenCalled();
  });

  it("should reject check and watch together", () => {
    const options: CliOptions = { check: true, watch: true };

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(1);
    expect(logger.error).toHaveBeenCalledWith("Error: --check cannot be used with --watch.");
    expect(generatorModule.checkGenerated).not.toHaveBeenCalled();
    expect(watcherModule.setupWatcher).not.toHaveBeenCalled();
  });

  it("should reject baseDir outside the current working directory", () => {
    const options: CliOptions = {};
    const outsideBaseDir = path.resolve(process.cwd(), "..", "outside-app");

    const result = handleCli(outsideBaseDir, outputPath, options, logger);

    expect(result).toBe(1);
    expect(logger.error).toHaveBeenCalledWith(
      "Error: baseDir must be inside the current working directory.",
    );
    expect(generatorModule.generate).not.toHaveBeenCalled();
  });

  it("should reject outputPath outside the current working directory", () => {
    const options: CliOptions = {};
    const outsideOutputPath = path.resolve(process.cwd(), "..", "rpc.ts");

    const result = handleCli(baseDir, outsideOutputPath, options, logger);

    expect(result).toBe(1);
    expect(logger.error).toHaveBeenCalledWith(
      "Error: outputPath must be inside the current working directory.",
    );
    expect(generatorModule.generate).not.toHaveBeenCalled();
  });

  it("should reject outputPath that resolves outside cwd through a symlink", () => {
    const options: CliOptions = {};
    const symlinkOutputPath = path.resolve(process.cwd(), "linked-output", "rpc.ts");
    const outsideOutputPath = path.resolve(process.cwd(), "..", "outside-app", "rpc.ts");
    const existsSpy = vi.spyOn(fs, "existsSync").mockReturnValue(true);
    const realpathSpy = vi.spyOn(fs.realpathSync, "native").mockImplementation((filePath) => {
      const resolvedPath = path.resolve(String(filePath));

      if (resolvedPath === symlinkOutputPath) {
        return outsideOutputPath;
      }

      return resolvedPath;
    });

    try {
      const result = handleCli(baseDir, symlinkOutputPath, options, logger);

      expect(result).toBe(1);
      expect(logger.error).toHaveBeenCalledWith(
        "Error: outputPath must be inside the current working directory.",
      );
      expect(generatorModule.generate).not.toHaveBeenCalled();
    } finally {
      existsSpy.mockRestore();
      realpathSpy.mockRestore();
    }
  });

  it("rejects missing two-dot child output below a symlink pointing outside cwd", () => {
    const cwd = path.resolve(process.cwd());
    const linkPath = path.join(cwd, "..generated");
    const outsideDir = path.resolve(cwd, "..", "outside-generated");
    const existsSpy = vi
      .spyOn(fs, "existsSync")
      .mockImplementation((filePath) => [cwd, linkPath].includes(String(filePath)));
    const realpathSpy = vi
      .spyOn(fs.realpathSync, "native")
      .mockImplementation((filePath) =>
        String(filePath) === linkPath ? outsideDir : String(filePath),
      );

    try {
      expect(handleCli(baseDir, path.join(linkPath, "nested", "rpc.ts"), {}, logger)).toBe(1);
      expect(logger.error).toHaveBeenCalledWith(
        "Error: outputPath must be inside the current working directory.",
      );
      expect(generatorModule.generate).not.toHaveBeenCalled();
    } finally {
      existsSpy.mockRestore();
      realpathSpy.mockRestore();
    }
  });

  it("should reject testManifestOutputPath outside the current working directory", () => {
    const options: CliOptions = {
      testManifestOutputPath: path.resolve(process.cwd(), "..", "rpc-test-manifest.ts"),
    };

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(1);
    expect(logger.error).toHaveBeenCalledWith(
      "Error: testManifestOutputPath must be inside the current working directory.",
    );
    expect(generatorModule.generate).not.toHaveBeenCalled();
  });

  it("should reject testManifestOutputPath matching outputPath", () => {
    const options: CliOptions = {
      testManifestOutputPath: outputPath,
    };

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(1);
    expect(logger.error).toHaveBeenCalledWith(
      "Error: testManifestOutputPath must be different from outputPath.",
    );
    expect(generatorModule.generate).not.toHaveBeenCalled();
  });

  it("should reject testManifestOutputPath that resolves to outputPath through a symlink", () => {
    const symlinkTestManifestOutputPath = path.resolve(
      process.cwd(),
      "linked-output",
      "rpc-test-manifest.ts",
    );
    const realOutputPath = path.resolve(process.cwd(), "outputDir");
    const options: CliOptions = {
      testManifestOutputPath: symlinkTestManifestOutputPath,
    };
    const existsSpy = vi.spyOn(fs, "existsSync").mockReturnValue(true);
    const realpathSpy = vi.spyOn(fs.realpathSync, "native").mockImplementation((filePath) => {
      const resolvedPath = path.resolve(String(filePath));

      if (resolvedPath === symlinkTestManifestOutputPath) {
        return realOutputPath;
      }

      return resolvedPath;
    });

    try {
      const result = handleCli(baseDir, outputPath, options, logger);

      expect(result).toBe(1);
      expect(logger.error).toHaveBeenCalledWith(
        "Error: testManifestOutputPath must be different from outputPath.",
      );
      expect(generatorModule.generate).not.toHaveBeenCalled();
    } finally {
      existsSpy.mockRestore();
      realpathSpy.mockRestore();
    }
  });

  it.each(["../params.ts", "nested/params.ts", "nested\\params.ts", ".", ".."])(
    "should reject paramsFile path %s",
    (paramsFile) => {
      const options: CliOptions = { paramsFile };

      const result = handleCli(baseDir, outputPath, options, logger);

      expect(result).toBe(1);
      expect(logger.error).toHaveBeenCalledWith(
        "Error: --params-file must be a filename, not a path.",
      );
      expect(generatorModule.generate).not.toHaveBeenCalled();
    },
  );

  it("should setup watcher when watch option is true", () => {
    const options: CliOptions = { paramsFile: "params.json", watch: true };

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(0);
    expect(generatorModule.generate).toHaveBeenCalledTimes(0);
    expect(watcherModule.setupWatcher).toHaveBeenCalledWith(
      expect.stringContaining("/testDir"),
      expect.any(Function),
      logger,
    );

    const mockedSetupWatcher = vi.mocked(watcherModule.setupWatcher);
    const callback = mockedSetupWatcher.mock.calls[0][1];
    void callback();

    expect(generatorModule.generate).toHaveBeenCalledTimes(1);
    expect(generatorModule.generate).toHaveBeenCalledWith({
      baseDir: expect.stringContaining("/testDir"),
      outputPath: expect.stringContaining("/outputDir"),
      paramsFileName: "params.json",
      logger,
    });
  });

  it("should work correctly when options are omitted", () => {
    const options: CliOptions = {};

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(0);
    expect(generatorModule.generate).toHaveBeenCalledWith({
      baseDir: expect.stringContaining("/testDir"),
      outputPath: expect.stringContaining("/outputDir"),
      paramsFileName: null,
      logger,
    });
    expect(watcherModule.setupWatcher).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("should return 1 and log error if generate throws an error", () => {
    const options: CliOptions = { paramsFile: "params.json" };
    const error = new Error("something went wrong");
    vi.mocked(generatorModule.generate).mockImplementation(() => {
      throw error;
    });

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(1);
    expect(logger.error).toHaveBeenCalledWith("Failed to generate: something went wrong");
  });

  it("should return 1 and log unknown error if generate throws a non-Error", () => {
    const options: CliOptions = { paramsFile: "params.json" };
    vi.mocked(generatorModule.generate).mockImplementation(() => {
      throw "non-error string";
    });

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(1);
    expect(logger.error).toHaveBeenCalledWith(
      "Unknown error occurred during generate: non-error string",
    );
  });

  it("reports generation failure to the watcher so it can retry", () => {
    const options: CliOptions = { paramsFile: "params.json", watch: true };
    const error = new Error("watch failure");
    vi.mocked(generatorModule.generate).mockImplementation(() => {
      throw error;
    });

    const result = handleCli(baseDir, outputPath, options, logger);

    expect(result).toBe(0); // watch mode itself starts successfully

    const mockedSetupWatcher = vi.mocked(watcherModule.setupWatcher);
    const callback = mockedSetupWatcher.mock.calls[0][1];
    expect(() => callback()).toThrow("RPC generation failed");

    expect(logger.error).toHaveBeenCalledWith("Failed to generate: watch failure");
  });
});
