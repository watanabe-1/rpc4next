import fs from "node:fs";
import path from "node:path";

const CONFIG_FILE_NAME = "rpc4next.config.json";

export interface CliConfig {
  baseDir?: string;
  outputPath?: string;
  paramsFile?: string;
  testManifestOutputPath?: string;
  nextTypesDir?: string;
  pageSources?: Record<string, string>;
}

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseConfig = (source: string): Record<string, unknown> => {
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new SyntaxError(`Invalid JSON in ${CONFIG_FILE_NAME}: ${error.message}`, {
      cause: error,
    });
  }

  if (!isObject(raw)) throw new Error(`${CONFIG_FILE_NAME} must contain a JSON object.`);

  return raw;
};

export const getConfigPath = (cwd = process.cwd()) => path.join(cwd, CONFIG_FILE_NAME);

export const loadCliConfig = (cwd = process.cwd()): CliConfig => {
  const configPath = getConfigPath(cwd);

  if (!fs.existsSync(configPath)) {
    return {};
  }

  const raw = parseConfig(fs.readFileSync(configPath, "utf8"));
  const config: CliConfig = {};

  for (const field of [
    "nextTypesDir",
    "pageSources",
    "baseDir",
    "outputPath",
    "paramsFile",
    "testManifestOutputPath",
  ] as const) {
    if (!Object.hasOwn(raw, field)) continue;

    const value = raw[field];
    if (field === "pageSources") {
      if (
        !isObject(value) ||
        Object.entries(value).some(([key, file]) => !key.startsWith("/") || !isNonEmptyString(file))
      ) {
        throw new Error(
          `${CONFIG_FILE_NAME} field "pageSources" must map URL paths to source files.`,
        );
      }
      config.pageSources = value as Record<string, string>;
      continue;
    }

    if (!isNonEmptyString(value)) {
      const expected = value === "" ? "a non-empty string" : "a string";
      throw new Error(`${CONFIG_FILE_NAME} field "${field}" must be ${expected}.`);
    }
    config[field] = value;
  }

  return config;
};
