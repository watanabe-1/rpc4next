import fs from "node:fs";
import path from "node:path";

import { getConfigPath, loadCliConfig } from "../config.js";
import { EXIT_FAILURE, EXIT_SUCCESS } from "../constants.js";
import {
  findPathOutsideCwd,
  getRealPathForContainment,
  isSameFilePath,
  isValidParamsFileName,
  isWithinCwd,
} from "../core/cli-paths.js";
import { generatePathStructure } from "../core/generate-path-structure.js";
import {
  assertNotNextReservedFile,
  generatedTargetKey,
  statOutputTarget,
  validateGeneratedTargets,
} from "../core/generated-file-safety.js";
import { isPathWithin, toPosixPath } from "../core/path-utils.js";
import { generate, resolveTestManifestOutputPath, staleParamsFiles } from "../generator.js";
import type { ExitCode, Logger } from "../types.js";
import {
  INIT_BASE_DIR,
  INIT_GENERATED_RPC_PATH,
  INIT_PARAMS_FILE,
  createInitTemplateFiles,
  type InitConfig,
} from "./templates.js";

export interface InitCommandOptions {
  dryRun?: boolean;
  force?: boolean;
}

type InitFileStatus = "created" | "skipped" | "dry-run";

const resolveInitConfig = (): InitConfig => {
  const existing = loadCliConfig();
  // Match Next.js discovery, checking before any template can create a directory.
  const baseDir = ["app", "src/app"].find((dir) => fs.existsSync(dir)) ?? INIT_BASE_DIR;
  if (fs.existsSync(baseDir) && !fs.statSync(baseDir).isDirectory()) {
    throw new Error(`App Router path ${baseDir} must be a directory.`);
  }
  if (existing.baseDir && !isSameFilePath(path.resolve(existing.baseDir), path.resolve(baseDir))) {
    throw new Error(
      `Configured baseDir ${existing.baseDir} conflicts with App Router directory ${baseDir}. Update rpc4next.config.json before initializing.`,
    );
  }
  const hasConfig = fs.existsSync(getConfigPath());
  if (hasConfig && (!existing.baseDir || !existing.outputPath)) {
    throw new Error(
      "Existing rpc4next.config.json must define baseDir and outputPath before initializing.",
    );
  }
  const config: InitConfig = {
    ...existing,
    baseDir,
    outputPath: existing.outputPath ?? INIT_GENERATED_RPC_PATH,
    ...(!hasConfig ? { paramsFile: INIT_PARAMS_FILE } : {}),
  };
  const outside = findPathOutsideCwd(config);
  if (outside) throw new Error(`${outside} must be inside the current working directory.`);
  if (config.paramsFile && !isValidParamsFileName(config.paramsFile)) {
    throw new Error("paramsFile must be a filename, not a path.");
  }
  if (config.paramsFile) assertNotNextReservedFile(path.join(baseDir, config.paramsFile));

  return config;
};

const validateInitTargets = (config: InitConfig, force = false) => {
  const { baseDir } = config;
  const contractTargets = generatePathStructure(
    toPosixPath(path.resolve(config.outputPath)),
    toPosixPath(path.resolve(baseDir)),
  ).paramsTypes.flatMap(({ dirPath }) =>
    config.paramsFile ? [path.join(dirPath, config.paramsFile)] : [],
  );
  const generatedTargets = [
    config.outputPath,
    resolveTestManifestOutputPath(toPosixPath(config.outputPath), config.testManifestOutputPath),
    ...contractTargets,
  ];
  for (const target of generatedTargets) assertNotNextReservedFile(target);
  const targets = [
    ...createInitTemplateFiles(config).map((file) => file.path),
    ...generatedTargets,
  ];
  const targetKeys = new Set<string>();
  for (const target of targets) {
    if (!isWithinCwd(path.resolve(target))) {
      throw new Error(`Init target ${target} must be inside the current working directory.`);
    }
    const realPath = getRealPathForContainment(path.resolve(target));
    const key = generatedTargetKey(realPath);
    if (targetKeys.has(key)) throw new Error(`Init target collision at ${target}.`);
    targetKeys.add(key);
    const stat = statOutputTarget(target);
    if (stat && !stat.isFile()) {
      throw new Error(`Init target ${target} must be a file.`);
    }
    if (baseDir === "src/app" && isPathWithin(target, "app")) {
      throw new Error(`Init target ${target} would create a root app and hide src/app.`);
    }
    let parent = path.dirname(path.resolve(target));
    while (!fs.existsSync(parent) && parent !== path.dirname(parent)) {
      parent = path.dirname(parent);
    }
    if (!fs.statSync(parent).isDirectory()) {
      throw new Error(`Init target ${target} has a parent that is not a directory.`);
    }
  }
  for (const target of targetKeys) {
    let parent = path.dirname(target);
    while (parent !== path.dirname(parent)) {
      if (targetKeys.has(generatedTargetKey(parent))) {
        throw new Error(`Init target collision: ${parent} is also a parent directory.`);
      }
      parent = path.dirname(parent);
    }
  }
  if (!force && fs.existsSync(config.outputPath)) return null;

  return { generatedTargets, protectedFilePaths: validateGeneratedTargets(generatedTargets) };
};

const logInitFile = (logger: Logger, status: InitFileStatus, filePath: string) => {
  logger.info(`${status} ${filePath}`);
};

const ensureParentDir = (filePath: string) => {
  fs.mkdirSync(path.resolve(path.dirname(filePath)), { recursive: true });
};

const writeInitFile = ({
  filePath,
  content,
  options,
  logger,
}: {
  filePath: string;
  content: string;
  options: InitCommandOptions;
  logger: Logger;
}): InitFileStatus => {
  if (fs.existsSync(filePath) && !options.force) {
    logInitFile(logger, "skipped", filePath);

    return "skipped";
  }

  if (options.dryRun) {
    logInitFile(logger, "dry-run", filePath);

    return "dry-run";
  }

  ensureParentDir(filePath);
  fs.writeFileSync(filePath, content, "utf8");
  logInitFile(logger, "created", filePath);

  return "created";
};

const writeGeneratedRpcFile = (
  config: InitConfig,
  plan: ReturnType<typeof validateInitTargets>,
  options: InitCommandOptions,
  logger: Logger,
): InitFileStatus => {
  const outputPath = path.resolve(config.outputPath);

  if (!plan || (fs.existsSync(outputPath) && !options.force)) {
    logInitFile(logger, "skipped", config.outputPath);

    return "skipped";
  }

  if (options.dryRun) {
    for (const target of plan.generatedTargets) {
      logInitFile(logger, "dry-run", toPosixPath(path.relative(process.cwd(), target)));
    }
    if (config.paramsFile) {
      for (const stale of staleParamsFiles(
        path.resolve(config.baseDir),
        config.paramsFile,
        plan.protectedFilePaths,
        "check",
      )) {
        logger.info(`dry-run remove ${toPosixPath(path.relative(process.cwd(), stale))}`);
      }
    }

    return "dry-run";
  }

  fs.mkdirSync(path.resolve(config.baseDir), { recursive: true });
  ensureParentDir(outputPath);
  generate({
    baseDir: toPosixPath(path.resolve(config.baseDir)),
    outputPath: toPosixPath(outputPath),
    paramsFileName: config.paramsFile ?? null,
    ...(config.testManifestOutputPath
      ? { testManifestOutputPath: toPosixPath(path.resolve(config.testManifestOutputPath)) }
      : {}),
    logger,
  });
  logInitFile(logger, "created", config.outputPath);

  return "created";
};

export const handleInitCommand = (options: InitCommandOptions, logger: Logger): ExitCode => {
  try {
    logger.info("Initializing rpc4next...", { event: "init" });

    const config = resolveInitConfig();
    const plan = validateInitTargets(config, options.force);
    for (const file of createInitTemplateFiles(config)) {
      writeInitFile({
        filePath: file.path,
        content: file.content,
        options,
        logger,
      });
    }

    writeGeneratedRpcFile(config, plan, options, logger);

    return EXIT_SUCCESS;
  } catch (error) {
    logger.error(
      `Failed to initialize rpc4next: ${error instanceof Error ? error.message : String(error)}`,
    );

    return EXIT_FAILURE;
  }
};
