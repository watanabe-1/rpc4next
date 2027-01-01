import fs from "node:fs";
import path from "node:path";

import { isPathWithin } from "./path-utils.js";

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

export const findPathOutsideCwd = ({
  baseDir,
  outputPath,
  testManifestOutputPath,
}: {
  baseDir: string;
  outputPath: string;
  testManifestOutputPath?: string | undefined;
}) => {
  for (const [field, target] of Object.entries({ baseDir, outputPath, testManifestOutputPath })) {
    if (target !== undefined && !isWithinCwd(path.resolve(target))) return field;
  }
};
