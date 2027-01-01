import fs from "node:fs";
import path from "node:path";

import { SUCCESS_INDENT_LEVEL, SUCCESS_PAD_LENGTH, SUCCESS_SEPARATOR } from "./constants.js";
import {
  generateTestManifest,
  generatePathStructure,
  ROUTE_CONTRACT_GENERATED_MARKER,
} from "./core/generate-path-structure.js";
import {
  assertNotNextReservedFile,
  generatedTargetKey,
  validateGeneratedTargets,
} from "./core/generated-file-safety.js";
import { isPathWithin, relativeFromRoot } from "./core/path-utils.js";
import { padMessage } from "./logger.js";
import type { Logger } from "./types.js";

const warnWildcardExports = (logger: Logger, exports: { file: string; source: string }[]) => {
  for (const { file, source } of exports) {
    const message = `Warning: ${relativeFromRoot(file)} uses export * from ${JSON.stringify(source)}. rpc4next does not expand wildcard exports; handlers may be missing. Use explicit named exports, such as export { GET } from ${JSON.stringify(source)}.`;
    if (logger.warn) logger.warn(message);
    else logger.error(message);
  }
};

const createTestManifestOutputPath = (outputPath: string) => {
  const parsed = path.posix.parse(outputPath);
  const extension = parsed.ext || ".ts";

  return path.posix.join(parsed.dir, `${parsed.name}-test-manifest${extension}`);
};

export const resolveTestManifestOutputPath = (
  outputPath: string,
  testManifestOutputPath?: string,
) => {
  return testManifestOutputPath ?? createTestManifestOutputPath(outputPath);
};

const isFileContentCurrent = (filePath: string, expectedContent: string): boolean => {
  return fs.existsSync(filePath) && fs.readFileSync(filePath, "utf8") === expectedContent;
};

const writeFileIfChanged = (
  filePath: string,
  nextContent: string,
  options: { ensureParentDir?: boolean } = {},
): boolean => {
  if (isFileContentCurrent(filePath, nextContent)) return false;

  if (options.ensureParentDir) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
  }
  fs.writeFileSync(filePath, nextContent);

  return true;
};

const listGeneratedCandidateFiles = (baseDir: string, paramsFileName: string): string[] => {
  const files: string[] = [];

  const visit = (dirPath: string) => {
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      const entryPath = path.join(dirPath, entry.name);

      if (entry.isDirectory()) {
        visit(entryPath);
        continue;
      }

      if (entry.isFile() && entry.name === paramsFileName) {
        files.push(entryPath);
      }
    }
  };

  if (!fs.existsSync(baseDir)) {
    return files;
  }

  visit(baseDir);

  return files;
};

export type GenerationOptions = {
  baseDir: string;
  outputPath: string;
  paramsFileName: string | null;
  testManifestOutputPath?: string;
  logger: Logger;
};

function* staleParamsFiles(
  baseDir: string,
  paramsFileName: string,
  protectedFilePaths: Set<string>,
  mode: "check" | "generate",
) {
  // Moved contracts can appear at paths that were never generated in this process.
  for (const filePath of listGeneratedCandidateFiles(baseDir, paramsFileName)) {
    const resolved = path.resolve(filePath);
    if (protectedFilePaths.has(generatedTargetKey(resolved)) || !isPathWithin(resolved, baseDir)) {
      continue;
    }

    // Files can disappear between scanning and cleanup in watch mode.
    if (mode === "generate" && !fs.existsSync(resolved)) continue;
    if (fs.readFileSync(resolved, "utf8").includes(ROUTE_CONTRACT_GENERATED_MARKER)) {
      yield resolved;
    }
  }
}

const prepareGeneration = ({
  baseDir,
  outputPath,
  paramsFileName,
  testManifestOutputPath: configuredTestManifestOutputPath,
  logger,
}: GenerationOptions) => {
  if (paramsFileName) {
    assertNotNextReservedFile(path.join(baseDir, paramsFileName));
  }

  const {
    wildcardExports = [],
    pageManifests = [],
    pathStructure,
    paramsTypes,
    routeManifests = [],
    validateSnapshot,
  } = generatePathStructure(outputPath, baseDir);
  warnWildcardExports(logger, wildcardExports);
  const testManifestOutputPath = resolveTestManifestOutputPath(
    outputPath,
    configuredTestManifestOutputPath,
  );
  const testManifest = generateTestManifest(testManifestOutputPath, routeManifests, pageManifests);
  const paramsFiles = paramsFileName
    ? paramsTypes.map(({ dirPath, paramsType }) => ({
        filePath: path.join(dirPath, paramsFileName),
        content: paramsType,
      }))
    : [];
  const protectedFilePaths = validateGeneratedTargets([
    outputPath,
    testManifestOutputPath,
    ...paramsFiles.map(({ filePath }) => filePath),
  ]);
  validateSnapshot?.();

  return { pathStructure, paramsFiles, protectedFilePaths, testManifestOutputPath, testManifest };
};

export const checkGenerated = (options: GenerationOptions): boolean => {
  const { baseDir, outputPath, paramsFileName, logger } = options;
  logger.info("Checking generated types...", { event: "check" });

  const { pathStructure, paramsFiles, protectedFilePaths, testManifestOutputPath, testManifest } =
    prepareGeneration(options);
  let isCurrent = true;

  const checkFile = (label: string, filePath: string, content: string) => {
    if (!isFileContentCurrent(filePath, content)) {
      logger.error(`Generated ${label} is stale: ${relativeFromRoot(filePath)}`);
      isCurrent = false;
    }
  };

  checkFile("path structure", outputPath, pathStructure);
  if (paramsFileName) {
    for (const { filePath, content } of paramsFiles) {
      checkFile("params file", filePath, content);
    }

    for (const filePath of staleParamsFiles(baseDir, paramsFileName, protectedFilePaths, "check")) {
      logger.error(`Generated params file should be removed: ${relativeFromRoot(filePath)}`);
      isCurrent = false;
    }
  }
  checkFile("test manifest", testManifestOutputPath, testManifest);

  if (isCurrent) {
    logger.success("Generated files are up to date.");
  }

  return isCurrent;
};

export const generate = (options: GenerationOptions) => {
  const { baseDir, outputPath, paramsFileName, logger } = options;
  logger.info("Generating types...", { event: "generate" });

  const { pathStructure, paramsFiles, protectedFilePaths, testManifestOutputPath, testManifest } =
    prepareGeneration(options);

  const logOutput = (changed: boolean, label: string, unchangedLabel: string, file: string) => {
    const message = padMessage(
      changed ? label : unchangedLabel,
      file,
      SUCCESS_SEPARATOR,
      SUCCESS_PAD_LENGTH,
    );
    logger[changed ? "success" : "info"](message, { indentLevel: SUCCESS_INDENT_LEVEL });
  };

  const wrotePath = writeFileIfChanged(outputPath, pathStructure, { ensureParentDir: true });
  logOutput(wrotePath, "Path structure type", "Unchanged path type", relativeFromRoot(outputPath));

  if (paramsFileName) {
    let wroteParamsFile = false;
    for (const { filePath, content } of paramsFiles) {
      if (writeFileIfChanged(filePath, content)) wroteParamsFile = true;
    }

    for (const filePath of staleParamsFiles(
      baseDir,
      paramsFileName,
      protectedFilePaths,
      "generate",
    )) {
      fs.rmSync(filePath, { force: true });
    }

    logOutput(wroteParamsFile, "Params types", "Unchanged params", paramsFileName);
  }

  const wroteManifest = writeFileIfChanged(testManifestOutputPath, testManifest, {
    ensureParentDir: options.testManifestOutputPath !== undefined,
  });
  logOutput(
    wroteManifest,
    "Test manifest",
    "Unchanged test manifest",
    relativeFromRoot(testManifestOutputPath),
  );
};
