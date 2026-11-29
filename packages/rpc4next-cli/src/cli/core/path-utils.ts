import path from "node:path";

// Checks lexical containment; callers resolve symlinks when required.
export const isPathWithin = (targetPath: string, baseDir: string): boolean => {
  const relativePath = path.relative(path.resolve(baseDir), path.resolve(targetPath));

  return (
    relativePath !== ".." &&
    !relativePath.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relativePath)
  );
};

export const createRelativeImportPath = (outputFile: string, inputFile: string) => {
  let relativePath = toPosixPath(path.relative(path.dirname(outputFile), inputFile)).replace(
    /\.tsx?$/,
    "",
  );

  // Add "./" if the file is in the same directory
  if (!relativePath.startsWith("../")) {
    relativePath = `./${relativePath}`;
  }

  return relativePath;
};

export const toPosixPath = (p: string): string => {
  return p.replace(/\\/g, "/");
};

export const relativeFromRoot = (filePath: string): string => {
  return path.relative(process.cwd(), filePath);
};
