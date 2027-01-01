import fs from "node:fs";
import path from "node:path";

import { getRealPathForContainment } from "./cli-paths.js";
import { ROUTE_CONTRACT_GENERATED_MARKER } from "./generate-path-structure.js";

export const isGeneratedFile = (filePath: string): boolean => {
  const [firstLine] = fs.readFileSync(filePath, "utf8").split(/\r?\n/, 1);

  return firstLine?.replace(/^\uFEFF/, "") === ROUTE_CONTRACT_GENERATED_MARKER;
};

export const assertNotNextReservedFile = (filePath: string): void => {
  const fileName = path.basename(filePath).toLowerCase();
  const reservedCodeFile =
    /^(page|route|layout|template|loading|error|global-error|not-found|global-not-found|default|forbidden|unauthorized)\.(js|jsx|ts|tsx|mdx)$/;
  const reservedMetadataFile =
    /^(robots\.(txt|js|ts)|sitemap\.(xml|js|ts)|manifest\.(json|webmanifest|js|ts)|favicon\.ico|(icon|apple-icon|opengraph-image|twitter-image)\d*\.(ico|jpg|jpeg|png|svg|gif|js|ts|tsx))$/;

  if (reservedCodeFile.test(fileName) || reservedMetadataFile.test(fileName)) {
    throw new Error(`Generation target collision at ${filePath}: Next.js reserved filename.`);
  }
};

export const generatedTargetKey = (filePath: string): string => {
  const resolvedPath = path.resolve(filePath);

  return process.platform === "win32" ? resolvedPath.toLowerCase() : resolvedPath;
};

export const statOutputTarget = (filePath: string) => {
  const stat = fs.statSync(filePath, { bigint: true, throwIfNoEntry: false });
  if (stat) return stat;

  // A missing target may sit below an unresolved directory link.
  let current = path.resolve(filePath);
  while (!fs.existsSync(current)) {
    if (fs.lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error(`Generation target collision at ${current}: unresolved symbolic link.`);
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  if (!fs.statSync(current).isDirectory()) {
    throw new Error(`Generation target ${filePath} has a parent that is not a directory.`);
  }

  return undefined;
};

export const assertTargetParents = (targets: Set<string>, label: string) => {
  for (const target of targets) {
    let parent = path.dirname(target);
    while (parent !== path.dirname(parent)) {
      if (targets.has(parent)) {
        throw new Error(`${label} target collision: ${parent} is also a parent directory.`);
      }
      parent = path.dirname(parent);
    }
  }
};

export const validateGeneratedTargets = (filePaths: string[]): Set<string> => {
  const targets = new Set<string>();
  const existingTargets = new Map<string, string>();

  for (const filePath of filePaths) {
    assertNotNextReservedFile(filePath);

    const key = generatedTargetKey(getRealPathForContainment(path.resolve(filePath)));

    if (targets.has(key)) {
      throw new Error(`Generation target collision at ${filePath}: duplicate output path.`);
    }
    targets.add(key);

    const stat = statOutputTarget(filePath);
    if (stat) {
      const identity = `${stat.dev}:${stat.ino}`;
      const previousTarget = existingTargets.get(identity);
      if (previousTarget !== undefined) {
        throw new Error(
          `Generation target collision at ${filePath}: same file as ${previousTarget}.`,
        );
      }
      existingTargets.set(identity, filePath);
    }

    if (stat && !isGeneratedFile(filePath)) {
      throw new Error(
        `Generation target collision at ${filePath}: existing file lacks the exact rpc4next generated marker on the first line.`,
      );
    }
  }

  assertTargetParents(targets, "Generation");

  // Stale contract cleanup also compares the original, lexical paths.
  for (const filePath of filePaths) targets.add(generatedTargetKey(filePath));

  return targets;
};
