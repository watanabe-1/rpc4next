import path from "node:path";
import { parseArgs } from "node:util";

import { handleCli } from "./cli-handler.js";
import { loadCliConfig } from "./config.js";
import { EXIT_FAILURE, EXIT_SUCCESS } from "./constants.js";
import { handleInitCommand } from "./init/init-command.js";
import { createLogger } from "./logger.js";
import { exportOpenApi } from "./openapi.js";
import type { CliOptions, Logger } from "./types.js";

/**
 * Normalize argv: - If argv looks like process.argv (["node", "script", ...]) -> slice(2) - If argv
 * already looks like user args (["-w", ...]) -> keep as-is
 */
function normalizeUserArgs(argv: string[]): string[] {
  if (argv.length === 0) return [];

  // If the first arg starts with "-" it's almost certainly already user args.
  if (argv[0].startsWith("-")) return argv;

  // Only strip the first two tokens when argv clearly looks like process.argv.
  // Keep plain user args like ["src", "types.ts"] as-is.
  const runtimeToken = path.basename(argv[0]).toLowerCase();
  const knownRuntimes = new Set(["node", "node.exe", "bun", "bun.exe", "deno", "deno.exe"]);
  if (knownRuntimes.has(runtimeToken) && argv.length >= 2) {
    return argv.slice(2);
  }

  return argv;
}

function printHelp(logger: Logger) {
  const text = `
Generate RPC client type definitions based on the Next.js path structure.

Usage:
  rpc4next init [--dry-run] [--force]
  rpc4next openapi [--output openapi.json] [--check]
  rpc4next <baseDir> <outputPath> [options]
  rpc4next [options]

First run:
  Run next typegen in your Next.js project before initializing or generating.
  Preview setup with rpc4next init --dry-run or generate directly, for example:
  rpc4next app src/generated/rpc.ts --params-file route-contract.ts

Arguments:
  baseDir       Next.js App Router directory (app or src/app)
  outputPath    Output path for the generated type definitions
                Both can be omitted when rpc4next.config.json in the current
                directory provides them

Init options:
  --dry-run                    Show files that would be created without writing
  --force                      Overwrite existing files when initializing

OpenAPI options:
  -o, --output <path>          Write openapi.json or *.openapi.json in the project
  -c, --check                  Check configured RPC files and compare the document
  Set up Next.js instrumentation, then run next typegen and rpc4next first.
  OpenAPI checks require baseDir and outputPath in rpc4next.config.json.

Generation options:
  -w, --watch                  Regenerate on file changes
  -c, --check                  Check without writing (cannot be used with --watch)
  -p, --params-file <filename> Generate route contracts using a filename without a path

  -h, --help                   Show help
`.trim();

  logger.info(text);
}

// parseArgs does not support a flag with an optional value. Consume it before strict parsing.
function extractParamsFile(args: string[]) {
  const remaining: string[] = [];
  let paramsFile: CliOptions["paramsFile"];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith("--params-file=") || arg.startsWith("-p=")) {
      paramsFile = arg.slice(arg.indexOf("=") + 1) || true;
      continue;
    }

    if (arg !== "--params-file" && arg !== "-p") {
      remaining.push(arg);
      continue;
    }

    const next = args[i + 1];
    if (next !== undefined && !next.startsWith("-")) {
      paramsFile = next;
      i++;
    } else {
      paramsFile = true;
    }
  }

  return { remaining, paramsFile };
}

async function runOpenApi(output: string, check: boolean, logger: Logger) {
  if (check) {
    const { baseDir, outputPath, paramsFile, testManifestOutputPath } = loadCliConfig();
    if (!baseDir || !outputPath) {
      throw new Error(
        "Set baseDir and outputPath in rpc4next.config.json before running openapi --check.",
      );
    }
    const status = handleCli(
      baseDir,
      outputPath,
      {
        watch: false,
        check: true,
        ...(paramsFile !== undefined ? { paramsFile } : {}),
        ...(testManifestOutputPath !== undefined ? { testManifestOutputPath } : {}),
      },
      logger,
    );
    if (status !== EXIT_SUCCESS) {
      throw new Error(
        "RPC file check failed. Run next typegen and rpc4next before openapi --check.",
      );
    }
  }
  await exportOpenApi(output, check);
}

export const runCli = (argv: string[], logger: Logger = createLogger()) => {
  try {
    const userArgs = normalizeUserArgs(argv);

    if (userArgs[0] === "openapi") {
      const { values } = parseArgs({
        args: userArgs.slice(1),
        options: {
          output: { type: "string", short: "o", default: "openapi.json" },
          check: { type: "boolean", short: "c", default: false },
          help: { type: "boolean", short: "h" },
        },
        allowPositionals: false,
        strict: true,
      });
      if (values.help) {
        printHelp(logger);

        return process.exit(0);
      }

      void runOpenApi(values.output, values.check, logger).then(
        () => {
          logger.success(
            `OpenAPI document ${values.check ? "is current" : "written"}: ${values.output}`,
          );
          process.exit(0);
        },
        (error: unknown) => {
          logger.error(
            `OpenAPI export failed: ${error instanceof Error ? error.message : String(error)}`,
          );
          process.exit(1);
        },
      );

      return;
    }

    if (userArgs[0] === "init") {
      const { values } = parseArgs({
        args: userArgs.slice(1),
        options: {
          "dry-run": { type: "boolean" },
          force: { type: "boolean" },
          help: { type: "boolean", short: "h" },
        },
        allowPositionals: false,
        strict: true,
      });

      if (values.help) {
        printHelp(logger);

        return process.exit(0);
      }

      return process.exit(
        handleInitCommand(
          {
            dryRun: Boolean(values["dry-run"]),
            force: Boolean(values.force),
          },
          logger,
        ) as number,
      );
    }

    const { remaining, paramsFile: paramsFileRaw } = extractParamsFile(userArgs);

    const { values, positionals } = parseArgs({
      args: remaining,
      options: {
        watch: { type: "boolean", short: "w" },
        check: { type: "boolean", short: "c" },
        help: { type: "boolean", short: "h" },
      },
      allowPositionals: true,
      strict: true,
    });

    if (values.help) {
      printHelp(logger);
      process.exit(0);
    }

    if (positionals.length > 2) {
      throw new Error("Too many arguments. Expected <baseDir> <outputPath>.");
    }
    const config = loadCliConfig();
    const baseDir = positionals[0] ?? config.baseDir;
    const outputPath = positionals[1] ?? config.outputPath;
    const paramsFile = paramsFileRaw ?? config.paramsFile;

    if (!baseDir || !outputPath) {
      logger.error("Missing required arguments: <baseDir> <outputPath>");
      printHelp(logger);
      process.exit(EXIT_FAILURE as number);
    }

    const options: CliOptions = {
      watch: Boolean(values.watch),
      check: Boolean(values.check),
      // paramsFile semantics:
      // - undefined: not specified
      // - true: specified without filename
      // - string: specified with filename
      ...(paramsFile !== undefined ? { paramsFile } : {}),
      ...(config.testManifestOutputPath !== undefined
        ? { testManifestOutputPath: config.testManifestOutputPath }
        : {}),
    };

    void Promise.resolve(handleCli(baseDir, outputPath, options, logger))
      .then((exitCode) => {
        if (!options.watch || exitCode !== EXIT_SUCCESS) {
          process.exit(exitCode as number);
        }
      })
      .catch((error: unknown) => {
        logger.error(
          `Unexpected error occurred:${error instanceof Error ? error.message : String(error)}`,
        );
        process.exit(EXIT_FAILURE as number);
      });
  } catch (error) {
    // parseArgs throws on unknown options in strict mode, etc.
    logger.error(error instanceof Error ? error.message : `Invalid arguments: ${String(error)}`);
    printHelp(logger);
    process.exit(EXIT_FAILURE as number);
  }
};
