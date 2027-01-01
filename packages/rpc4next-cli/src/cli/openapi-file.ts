import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { isPathWithin } from "./core/path-utils.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isStringList = (value: unknown) =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

// Only accept legacy coverage data when replacing a previous export.
const hasMarker = (value: Record<string, unknown>, existing: boolean) => {
  const legacy = value["x-coverage"];
  if (legacy === undefined) return value["x-rpc4next"] === true;

  return (
    existing &&
    !("x-rpc4next" in value) &&
    isRecord(legacy) &&
    isStringList(legacy.excluded) &&
    isStringList(legacy.incomplete)
  );
};

const parseDocument = (raw: string, source: string, existing = false) => {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (cause) {
    throw new Error(`Invalid JSON in ${source}.`, { cause });
  }
  if (
    !isRecord(value) ||
    typeof value.openapi !== "string" ||
    !/^3\.1\.\d+$/.test(value.openapi) ||
    !isRecord(value.info) ||
    typeof value.info.title !== "string" ||
    typeof value.info.version !== "string" ||
    !isRecord(value.paths) ||
    !hasMarker(value, existing)
  ) {
    throw new Error(`Expected an rpc4next OpenAPI 3.1 document in ${source}.`);
  }

  return value;
};

const inspectOutput = (filename: string) => {
  const cwd = process.cwd();
  const target = path.resolve(cwd, filename);
  if (!isPathWithin(target, cwd) || !/^(?:[^:]+\.)?openapi\.json$/.test(path.basename(target))) {
    throw new Error(
      "Output must be openapi.json or *.openapi.json inside the current working directory.",
    );
  }

  let directory = cwd;
  for (const segment of path.relative(cwd, path.dirname(target)).split(path.sep)) {
    directory = path.join(directory, segment);
    if (!fs.lstatSync(directory, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error(`Expected an existing output directory without symlinks: ${directory}`);
    }
  }
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (stat && (!stat.isFile() || stat.nlink !== 1)) {
    throw new Error(`Expected a regular OpenAPI output file without links: ${target}`);
  }
  const current = stat ? fs.readFileSync(target, "utf8") : undefined;
  if (current !== undefined) parseDocument(current, target, true);

  return { target, current };
};

export const resolveOpenApiOutput = (filename: string): string => inspectOutput(filename).target;

export const saveOpenApiDocument = (outputPath: string, raw: string, check: boolean): void => {
  // Recheck after the application has run, even when the CLI already resolved the path.
  const { target, current } = inspectOutput(outputPath);
  const document = parseDocument(raw, "OpenAPI generator output");
  const content = JSON.stringify(document, null, 2) + "\n";
  if (current === content) return;
  if (check) throw new Error(`OpenAPI output is missing or stale: ${target}`);

  const temporary = path.join(path.dirname(target), `.rpc4next-${randomUUID()}.tmp`);
  const fd = fs.openSync(temporary, "wx");
  try {
    try {
      fs.writeFileSync(fd, content);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temporary, target);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
};
