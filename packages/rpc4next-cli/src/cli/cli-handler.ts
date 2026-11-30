import fs from "node:fs";
import path from "node:path";

import { EXIT_FAILURE, EXIT_SUCCESS } from "./constants.js";
import { assertNotNextReservedFile } from "./core/generated-file-safety.js";
import { isPathWithin, toPosixPath } from "./core/path-utils.js";
import { checkGenerated, generate } from "./generator.js";
import type { CliOptions, ExitCode, Logger } from "./types.js";
import { setupWatcher } from "./watcher.js";

const handleGenerateSafely = (
  baseDir: string,
  outputPath: string,
  paramsFileName: string | null,
  testManifestOutputPath: string | undefined,
  logger: Logger,
  preserveCache = false,
): ExitCode => {
  try {
    generate({
      baseDir,
      outputPath,
      paramsFileName,
      ...(testManifestOutputPath ? { testManifestOutputPath } : {}),
      logger,
      preserveCache,
    });

    return EXIT_SUCCESS;
  } catch (error) {
    if (error instanceof Error) {
      logger.error(`Failed to generate: ${error.message}`);
    } else {
      logger.error(`Unknown error occurred during generate: ${String(error)}`);
    }

    return EXIT_FAILURE;
  }
};

const handleCheckSafely = (
  baseDir: string,
  outputPath: string,
  paramsFileName: string | null,
  testManifestOutputPath: string | undefined,
  logger: Logger,
): ExitCode => {
  try {
    return checkGenerated({
      baseDir,
      outputPath,
      paramsFileName,
      ...(testManifestOutputPath ? { testManifestOutputPath } : {}),
      logger,
    })
      ? EXIT_SUCCESS
      : EXIT_FAILURE;
  } catch (error) {
    if (error instanceof Error) {
      logger.error(`Failed to check generated files: ${error.message}`);
    } else {
      logger.error(`Unknown error occurred during check: ${String(error)}`);
    }

    return EXIT_FAILURE;
  }
};

export const isValidParamsFileName = (paramsFileName: string): boolean => {
  return (
    paramsFileName !== "." &&
    paramsFileName !== ".." &&
    !paramsFileName.includes("/") &&
    !paramsFileName.includes("\\") &&
    !path.isAbsolute(paramsFileName) &&
    path.basename(paramsFileName) === paramsFileName
  );
};

export const isWithinCwd = (resolvedPath: string): boolean => {
  const cwd = getRealPathForContainment(path.resolve(process.cwd()));
  const targetPath = getRealPathForContainment(resolvedPath);

  return isPathWithin(targetPath, cwd);
};

export const getRealPathForContainment = (resolvedPath: string): string => {
  if (fs.existsSync(resolvedPath)) {
    return fs.realpathSync.native(resolvedPath);
  }

  const segments: string[] = [];
  let currentPath = resolvedPath;

  while (!fs.existsSync(currentPath)) {
    const parentPath = path.dirname(currentPath);

    if (parentPath === currentPath) {
      return resolvedPath;
    }

    segments.unshift(path.basename(currentPath));
    currentPath = parentPath;
  }

  return path.resolve(fs.realpathSync.native(currentPath), ...segments);
};

const normalizePathForComparison = (filePath: string): string => {
  const normalizedPath = path.normalize(filePath);

  return process.platform === "win32" ? normalizedPath.toLowerCase() : normalizedPath;
};

export const isSameFilePath = (leftPath: string, rightPath: string): boolean => {
  return (
    normalizePathForComparison(getRealPathForContainment(leftPath)) ===
    normalizePathForComparison(getRealPathForContainment(rightPath))
  );
};

export const handleCli = (
  baseDir: string,
  outputPath: string,
  options: CliOptions,
  logger: Logger,
): ExitCode => {
  const resolvedBaseDirNative = path.resolve(baseDir);
  const resolvedOutputPathNative = path.resolve(outputPath);
  const resolvedTestManifestOutputPathNative = options.testManifestOutputPath
    ? path.resolve(options.testManifestOutputPath)
    : undefined;
  const resolvedBaseDir = toPosixPath(resolvedBaseDirNative);
  const resolvedOutputPath = toPosixPath(resolvedOutputPathNative);
  const resolvedTestManifestOutputPath = resolvedTestManifestOutputPathNative
    ? toPosixPath(resolvedTestManifestOutputPathNative)
    : undefined;

  const paramsFileName = typeof options.paramsFile === "string" ? options.paramsFile : null;

  if (!isWithinCwd(resolvedBaseDirNative)) {
    logger.error("Error: baseDir must be inside the current working directory.");

    return EXIT_FAILURE;
  }

  if (!isWithinCwd(resolvedOutputPathNative)) {
    logger.error("Error: outputPath must be inside the current working directory.");

    return EXIT_FAILURE;
  }

  if (resolvedTestManifestOutputPathNative && !isWithinCwd(resolvedTestManifestOutputPathNative)) {
    logger.error("Error: testManifestOutputPath must be inside the current working directory.");

    return EXIT_FAILURE;
  }

  if (
    resolvedTestManifestOutputPathNative &&
    isSameFilePath(resolvedTestManifestOutputPathNative, resolvedOutputPathNative)
  ) {
    logger.error("Error: testManifestOutputPath must be different from outputPath.");

    return EXIT_FAILURE;
  }

  if (options.paramsFile !== undefined && !paramsFileName) {
    logger.error("Error: --params-file requires a filename.");

    return EXIT_FAILURE;
  }

  if (paramsFileName && !isValidParamsFileName(paramsFileName)) {
    logger.error("Error: --params-file must be a filename, not a path.");

    return EXIT_FAILURE;
  }

  if (options.watch && options.check) {
    logger.error("Error: --check cannot be used with --watch.");

    return EXIT_FAILURE;
  }

  if (paramsFileName) {
    try {
      assertNotNextReservedFile(path.join(resolvedBaseDirNative, paramsFileName));
    } catch (error) {
      logger.error((error as Error).message);

      return EXIT_FAILURE;
    }
  }

  if (options.check) {
    return handleCheckSafely(
      resolvedBaseDir,
      resolvedOutputPath,
      paramsFileName,
      resolvedTestManifestOutputPath,
      logger,
    );
  }

  if (options.watch) {
    setupWatcher(
      resolvedBaseDir,
      () => {
        // Watch mode keeps scan caches warm and invalidates changed paths in the watcher.
        const code = handleGenerateSafely(
          resolvedBaseDir,
          resolvedOutputPath,
          paramsFileName,
          resolvedTestManifestOutputPath,
          logger,
          true,
        );
        if (code !== EXIT_SUCCESS)
          throw new Error("RPC generation failed; waiting for valid source and metadata.");
      },
      logger,
    );

    return EXIT_SUCCESS;
  }

  return handleGenerateSafely(
    resolvedBaseDir,
    resolvedOutputPath,
    paramsFileName,
    resolvedTestManifestOutputPath,
    logger,
  );
};
