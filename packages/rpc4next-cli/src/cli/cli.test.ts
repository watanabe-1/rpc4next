import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as cliHandler from "./cli-handler.js";
import { runCli } from "./cli.js";
import * as configModule from "./config.js";
import { EXIT_FAILURE } from "./constants.js";
import * as initCommand from "./init/init-command.js";
import * as loggerModule from "./logger.js";
import * as openapi from "./openapi.js";
import * as watcherModule from "./watcher.js";

const flushAsync = async () => {
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

class ExitSignal extends Error {
  constructor(readonly code: number | undefined) {
    super(`process.exit(${String(code)})`);
  }
}

describe("runCli", () => {
  let processExitSpy: ReturnType<typeof vi.spyOn>;
  const mockLogger = {
    error: vi.fn<(...args: unknown[]) => void>(),
    info: vi.fn<(...args: unknown[]) => void>(),
    success: vi.fn<(...args: unknown[]) => void>(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(loggerModule, "createLogger").mockReturnValue(mockLogger);
    vi.spyOn(configModule, "loadCliConfig").mockReturnValue({});
    processExitSpy = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exports without config and checks the configured RPC artifacts before comparing OpenAPI", async () => {
    const generate = vi.spyOn(openapi, "exportOpenApi").mockResolvedValue();
    const check = vi.spyOn(cliHandler, "handleCli").mockReturnValue(0);
    runCli(["node", "cli", "openapi"]);
    await flushAsync();
    expect(generate).toHaveBeenCalledWith("openapi.json", false);
    expect(configModule.loadCliConfig).not.toHaveBeenCalled();
    vi.mocked(configModule.loadCliConfig).mockReturnValue({
      baseDir: "src/app",
      outputPath: "rpc.ts",
      paramsFile: "route-contract.ts",
      testManifestOutputPath: "manifest.ts",
    });
    runCli(["openapi", "--output", "docs/public.openapi.json", "--check"]);
    await flushAsync();
    expect(generate).toHaveBeenCalledWith("docs/public.openapi.json", true);
    expect(check).toHaveBeenCalledWith(
      "src/app",
      "rpc.ts",
      {
        watch: false,
        check: true,
        paramsFile: "route-contract.ts",
        testManifestOutputPath: "manifest.ts",
      },
      mockLogger,
    );
    expect(processExitSpy).toHaveBeenCalledWith(0);
  });

  it("does not start Next.js when RPC configuration is absent or artifacts are stale", async () => {
    const generate = vi.spyOn(openapi, "exportOpenApi").mockResolvedValue();
    const check = vi.spyOn(cliHandler, "handleCli").mockReturnValue(1);
    runCli(["openapi", "-c"]);
    await flushAsync();
    expect(mockLogger.error).toHaveBeenCalledWith(expect.stringContaining("rpc4next.config.json"));
    expect(check).not.toHaveBeenCalled();
    vi.mocked(configModule.loadCliConfig).mockReturnValue({ baseDir: "app", outputPath: "rpc.ts" });
    runCli(["openapi", "--check"]);
    await flushAsync();
    expect(mockLogger.error).toHaveBeenCalledWith(expect.stringContaining("next typegen"));
    expect(generate).not.toHaveBeenCalled();
    expect(processExitSpy).toHaveBeenCalledWith(1);
  });

  it("reports OpenAPI export failures and rejects incompatible flags", async () => {
    const generate = vi.spyOn(openapi, "exportOpenApi").mockRejectedValue(new Error("stale"));
    runCli(["openapi", "--watch"]);
    expect(generate).not.toHaveBeenCalled();
    runCli(["openapi"]);
    await flushAsync();
    expect(mockLogger.error).toHaveBeenCalledWith(expect.stringContaining("stale"));
    expect(processExitSpy).toHaveBeenCalledWith(1);
  });

  it("calls handleCli with required positionals", async () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);

    runCli(["node", "cli", "src", "types.ts"]);
    await flushAsync();

    expect(handleCliSpy).toHaveBeenCalledWith(
      "src",
      "types.ts",
      { watch: false, check: false },
      mockLogger,
    );
  });

  it("runs init command with init options", () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);
    const handleInitSpy = vi.spyOn(initCommand, "handleInitCommand").mockReturnValue(0);

    runCli(["node", "cli", "init", "--dry-run", "--force"]);

    expect(handleInitSpy).toHaveBeenCalledWith({ dryRun: true, force: true }, mockLogger);
    expect(handleCliSpy).not.toHaveBeenCalled();
    expect(processExitSpy).toHaveBeenCalledWith(0);
  });

  it("loads required args from rpc4next.config.json when positionals are omitted", async () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);
    vi.spyOn(configModule, "loadCliConfig").mockReturnValue({
      baseDir: "app",
      outputPath: "src/generated/rpc.ts",
      paramsFile: "params.ts",
      testManifestOutputPath: "test/generated/rpc-test-manifest.ts",
    });

    runCli(["node", "cli"]);
    await flushAsync();

    expect(handleCliSpy).toHaveBeenCalledWith(
      "app",
      "src/generated/rpc.ts",
      {
        watch: false,
        check: false,
        paramsFile: "params.ts",
        testManifestOutputPath: "test/generated/rpc-test-manifest.ts",
      },
      mockLogger,
    );
  });

  it("prefers CLI args over config values", async () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);
    vi.spyOn(configModule, "loadCliConfig").mockReturnValue({
      baseDir: "app",
      outputPath: "src/generated/rpc.ts",
      paramsFile: "params.ts",
    });

    runCli(["node", "cli", "custom-app", "custom-rpc.ts", "-p", "custom.ts"]);
    await flushAsync();

    expect(handleCliSpy).toHaveBeenCalledWith(
      "custom-app",
      "custom-rpc.ts",
      {
        watch: false,
        check: false,
        paramsFile: "custom.ts",
      },
      mockLogger,
    );
  });

  it("exits with failure and prints help when required args are missing", () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
      throw new ExitSignal(code);
    }) as never);

    expect(() => runCli(["node", "cli", "src"])).toThrow(ExitSignal);

    expect(handleCliSpy).not.toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalledWith(
      "Missing required arguments: <baseDir> <outputPath>",
    );
    expect(mockLogger.info).toHaveBeenCalled();
    expect(exitSpy).toHaveBeenCalledWith(EXIT_FAILURE);
  });

  it("exits with returned code when --watch is not set", async () => {
    vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);

    runCli(["node", "cli", "src", "types.ts"]);
    await flushAsync();

    expect(processExitSpy).toHaveBeenCalledWith(0);
  });

  it.each([
    [["src", "types.ts", "--watch", "--check"], "Error: --check cannot be used with --watch."],
    [
      ["src", "../outside.ts", "--watch"],
      "Error: outputPath must be inside the current working directory.",
    ],
    [["src", "../outside.ts"], "Error: outputPath must be inside the current working directory."],
  ])("exits with failure for invalid arguments: %j", async (args, message) => {
    const watcherSpy = vi.spyOn(watcherModule, "setupWatcher");

    runCli(args);
    await flushAsync();

    expect(mockLogger.error).toHaveBeenCalledWith(message);
    expect(processExitSpy).toHaveBeenCalledWith(EXIT_FAILURE);
    expect(watcherSpy).not.toHaveBeenCalled();
  });

  it("starts the watcher and does not exit on success", async () => {
    const watcherSpy = vi.spyOn(watcherModule, "setupWatcher").mockReturnValue(async () => {});

    runCli(["src", "types.ts", "--watch"]);
    await flushAsync();

    expect(watcherSpy).toHaveBeenCalledOnce();
    expect(processExitSpy).not.toHaveBeenCalled();
  });

  it("does not call process.exit when --watch is set", async () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);

    runCli(["node", "cli", "src", "types.ts", "--watch"]);
    await flushAsync();

    expect(handleCliSpy).toHaveBeenCalledWith(
      "src",
      "types.ts",
      { watch: true, check: false },
      mockLogger,
    );
    expect(processExitSpy).not.toHaveBeenCalled();
  });

  it("supports short watch flag (-w) for README-like usage", async () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);

    runCli(["node", "cli", "app", "src/types/rpc.ts", "-w"]);
    await flushAsync();

    expect(handleCliSpy).toHaveBeenCalledWith(
      "app",
      "src/types/rpc.ts",
      { watch: true, check: false },
      mockLogger,
    );
    expect(processExitSpy).not.toHaveBeenCalled();
  });

  it.each([
    { argv: ["node", "cli", "src", "types.ts", "-p"], expected: true },
    { argv: ["src", "types.ts", "-p=file=name.ts"], expected: "file=name.ts" },
    { argv: ["src", "types.ts", "-p", "one.ts", "--params-file=two.ts"], expected: "two.ts" },
    {
      argv: ["node", "cli", "src", "types.ts", "-p", "foo.ts"],
      expected: "foo.ts",
    },
    {
      argv: ["node", "cli", "src", "types.ts", "--params-file"],
      expected: true,
    },
    {
      argv: ["node", "cli", "src", "types.ts", "--params-file", "foo.ts"],
      expected: "foo.ts",
    },
    {
      argv: ["node", "cli", "src", "types.ts", "--params-file=foo.ts"],
      expected: "foo.ts",
    },
    {
      argv: ["node", "cli", "src", "types.ts", "--params-file="],
      expected: true,
    },
  ])("parses params-file option: $argv", async ({ argv, expected }) => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);

    runCli(argv);
    await flushAsync();

    expect(handleCliSpy).toHaveBeenCalledWith(
      "src",
      "types.ts",
      { watch: false, check: false, paramsFile: expected },
      mockLogger,
    );
  });

  it("parses check flag", async () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);

    runCli(["node", "cli", "src", "types.ts", "--check"]);
    await flushAsync();

    expect(handleCliSpy).toHaveBeenCalledWith(
      "src",
      "types.ts",
      { watch: false, check: true },
      mockLogger,
    );
  });

  it("normalizes argv shape from process.argv and user-args-only", async () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);

    runCli(["node", "cli", "src", "types.ts"]);
    runCli(["src", "types.ts"]);
    await flushAsync();

    expect(handleCliSpy).toHaveBeenNthCalledWith(
      1,
      "src",
      "types.ts",
      { watch: false, check: false },
      mockLogger,
    );
    expect(handleCliSpy).toHaveBeenNthCalledWith(
      2,
      "src",
      "types.ts",
      { watch: false, check: false },
      mockLogger,
    );
  });

  it("normalizes argv when runtime token is a full executable path", async () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);

    runCli([
      "/usr/local/bin/node",
      "/work/rpc4next/packages/rpc4next-cli/dist/index.js",
      "src",
      "types.ts",
    ]);
    await flushAsync();

    expect(handleCliSpy).toHaveBeenCalledWith(
      "src",
      "types.ts",
      { watch: false, check: false },
      mockLogger,
    );
  });

  it("accepts user-args-only help flag that starts with '-'", () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
      throw new ExitSignal(code);
    }) as never);

    expect(() => runCli(["--help"])).toThrow(ExitSignal);

    expect(handleCliSpy).not.toHaveBeenCalled();
    expect(mockLogger.info).toHaveBeenCalledWith(expect.stringContaining("next typegen"));
    expect(mockLogger.info).toHaveBeenCalledWith(
      expect.stringContaining("--params-file <filename>"),
    );
    expect(mockLogger.info).toHaveBeenCalledWith(
      expect.stringContaining("--params-file route-contract.ts"),
    );
    expect(exitSpy).toHaveBeenCalledWith(0);
  });

  it.each([["-h"], ["--help"]])("exits 0 and skips handleCli on help: %s", (helpFlag) => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
      throw new ExitSignal(code);
    }) as never);

    expect(() => runCli(["node", "cli", helpFlag])).toThrow(ExitSignal);

    expect(handleCliSpy).not.toHaveBeenCalled();
    expect(mockLogger.info).toHaveBeenCalled();
    expect(exitSpy).toHaveBeenCalledWith(0);
  });

  it.each(["", "--check"])("rejects extra generation paths with %s", (flag) => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);
    runCli(["node", "cli", "app", "types.ts", "extra.ts", ...(flag ? [flag] : [])]);
    expect(handleCliSpy).not.toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalledWith(expect.stringContaining("Too many arguments"));
    expect(processExitSpy).toHaveBeenCalledWith(EXIT_FAILURE);
  });

  it("exits with failure on unknown option", () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);

    runCli(["node", "cli", "src", "types.ts", "--unknown"]);

    expect(handleCliSpy).not.toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalledTimes(1);
    expect(mockLogger.info).toHaveBeenCalledTimes(1);
    expect(processExitSpy).toHaveBeenCalledWith(EXIT_FAILURE);
  });

  it("exits with failure when argv is empty", () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
      throw new ExitSignal(code);
    }) as never);

    expect(() => runCli([])).toThrow(ExitSignal);

    expect(handleCliSpy).not.toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalledWith(
      "Missing required arguments: <baseDir> <outputPath>",
    );
    expect(exitSpy).toHaveBeenCalledWith(EXIT_FAILURE);
  });

  it("treats `-p --watch` as paramsFile=true and watch=true", async () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);

    runCli(["node", "cli", "src", "types.ts", "-p", "--watch"]);
    await flushAsync();

    expect(handleCliSpy).toHaveBeenCalledWith(
      "src",
      "types.ts",
      { watch: true, check: false, paramsFile: true },
      mockLogger,
    );
    expect(processExitSpy).not.toHaveBeenCalled();
  });

  it("logs and exits when handleCli throws Error", async () => {
    vi.spyOn(cliHandler, "handleCli").mockRejectedValue(new Error("Something went wrong"));

    runCli(["node", "cli", "src", "types.ts"]);
    await flushAsync();

    expect(mockLogger.error).toHaveBeenCalledWith("Unexpected error occurred:Something went wrong");
    expect(processExitSpy).toHaveBeenCalledWith(EXIT_FAILURE);
  });

  it("logs and exits when handleCli throws non-Error", async () => {
    vi.spyOn(cliHandler, "handleCli").mockRejectedValue("plain string error");

    runCli(["node", "cli", "src", "types.ts"]);
    await flushAsync();

    expect(mockLogger.error).toHaveBeenCalledWith("Unexpected error occurred:plain string error");
    expect(processExitSpy).toHaveBeenCalledWith(EXIT_FAILURE);
  });

  it("logs invalid arguments when non-Error is thrown in outer try block", () => {
    const handleCliSpy = vi.spyOn(cliHandler, "handleCli").mockResolvedValue(0);
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
      if (code === 0) throw "EXIT_NON_ERROR";
      throw new ExitSignal(code);
    }) as never);

    expect(() => runCli(["--help"])).toThrow(ExitSignal);

    expect(handleCliSpy).not.toHaveBeenCalled();
    expect(mockLogger.error).toHaveBeenCalledWith("Invalid arguments: EXIT_NON_ERROR");
    expect(exitSpy).toHaveBeenLastCalledWith(EXIT_FAILURE);
  });
});
