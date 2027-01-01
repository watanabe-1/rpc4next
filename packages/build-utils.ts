import { build, type BuildOptions } from "esbuild";
import glob from "fast-glob";

export const baseBuildOptions: BuildOptions = {
  outdir: "dist",
  target: "ES2022",
  format: "esm",
  minify: true,
};

export const buildLibrary = async (patterns: string[]) => {
  const entryPoints = await glob([...patterns, "!src/**/*.test.ts"]);

  await build({
    ...baseBuildOptions,
    entryPoints,
    outbase: "src",
    tsconfig: "tsconfig.build.json",
    platform: "neutral",
    bundle: false,
  });
};
