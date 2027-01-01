import path from "node:path";

import { EXIT_FAILURE, EXIT_SUCCESS } from "./constants.js";
import { findPathOutsideCwd, isSameFilePath, isValidParamsFileName } from "./core/cli-paths.js";
import { assertNotNextReservedFile } from "./core/generated-file-safety.js";
import { toPosixPath } from "./core/path-utils.js";
import { checkGenerated, generate, type GenerationOptions } from "./generator.js";
import type { CliOptions, ExitCode, Logger } from "./types.js";
import { setupWatcher } from "./watcher.js";

export {
  getRealPathForContainment,
  isSameFilePath,
  isValidParamsFileName,
  isWithinCwd,
} from "./core/cli-paths.js";

const runGeneration = (input: GenerationOptions, mode: "check" | "generate"): ExitCode => {
  try {
    if (mode === "check") return checkGenerated(input) ? EXIT_SUCCESS : EXIT_FAILURE;

    generate(input);

    return EXIT_SUCCESS;
  } catch (error) {
    const action = mode === "check" ? "check" : "generate";
    if (error instanceof Error) {
      const description = mode === "check" ? "check generated files" : "generate";
      input.logger.error(`Failed to ${description}: ${error.message}`);
    } else {
      input.logger.error(`Unknown error occurred during ${action}: ${String(error)}`);
    }

    return EXIT_FAILURE;
  }
};

const resolveGenerationOptions = (
  baseDir: string,
  outputPath: string,
  options: CliOptions,
  logger: Logger,
): GenerationOptions | string => {
  const testManifestOutputPath = options.testManifestOutputPath
    ? path.resolve(options.testManifestOutputPath)
    : undefined;
  const outside = findPathOutsideCwd({ baseDir, outputPath, testManifestOutputPath });
  if (outside) return `Error: ${outside} must be inside the current working directory.`;

  if (testManifestOutputPath && isSameFilePath(testManifestOutputPath, outputPath)) {
    return "Error: testManifestOutputPath must be different from outputPath.";
  }

  const paramsFileName = typeof options.paramsFile === "string" ? options.paramsFile : null;
  if (options.paramsFile !== undefined && !paramsFileName) {
    return "Error: --params-file requires a filename.";
  }
  if (paramsFileName && !isValidParamsFileName(paramsFileName)) {
    return "Error: --params-file must be a filename, not a path.";
  }
  if (options.watch && options.check) return "Error: --check cannot be used with --watch.";

  if (paramsFileName) {
    try {
      assertNotNextReservedFile(path.join(baseDir, paramsFileName));
    } catch (error) {
      return (error as Error).message;
    }
  }

  return {
    baseDir: toPosixPath(baseDir),
    outputPath: toPosixPath(outputPath),
    paramsFileName,
    ...(testManifestOutputPath
      ? { testManifestOutputPath: toPosixPath(testManifestOutputPath) }
      : {}),
    logger,
  };
};

export const handleCli = (
  baseDir: string,
  outputPath: string,
  options: CliOptions,
  logger: Logger,
): ExitCode => {
  const input = resolveGenerationOptions(
    path.resolve(baseDir),
    path.resolve(outputPath),
    options,
    logger,
  );
  if (typeof input === "string") {
    logger.error(input);

    return EXIT_FAILURE;
  }

  if (!options.watch) return runGeneration(input, options.check ? "check" : "generate");

  setupWatcher(
    input.baseDir,
    () => {
      if (runGeneration(input, "generate") !== EXIT_SUCCESS) {
        throw new Error("RPC generation failed; waiting for valid source and metadata.");
      }
    },
    logger,
  );

  return EXIT_SUCCESS;
};
