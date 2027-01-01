import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { writeTree } from "../../../../../packages/rpc4next-cli/src/test-helpers/tmp-dir.js";

export const workspace = fileURLToPath(new URL("../../../../../", import.meta.url));

export const prepareNextProject = (directory: string) => {
  fs.symlinkSync(
    path.join(workspace, "node_modules"),
    path.join(directory, "node_modules"),
    process.platform === "win32" ? "junction" : "dir",
  );
  const dependencies = Object.fromEntries(
    ["next", "react", "react-dom"].map((name) => {
      const manifest = path.join(workspace, "node_modules", name, "package.json");
      const { version } = JSON.parse(fs.readFileSync(manifest, "utf8")) as { version: string };

      return [name, version];
    }),
  );
  const rpc = path.join(workspace, "packages/rpc4next/src/rpc");
  writeTree(directory, {
    "package.json": JSON.stringify({
      private: true,
      type: "module",
      dependencies,
    }),
    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        lib: ["ES2022", "DOM", "DOM.Iterable"],
        module: "esnext",
        moduleResolution: "bundler",
        jsx: "react-jsx",
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        paths: {
          "rpc4next/client": [path.join(rpc, "client/index.ts")],
          "rpc4next/server": [path.join(rpc, "server/index.ts")],
          "rpc4next/server-only": [path.join(rpc, "server-only.ts")],
          "rpc4next/server/generated": [path.join(rpc, "server/generated.ts")],
          "rpc4next/client/generated": [path.join(rpc, "client/generated.ts")],
          "rpc4next/client/test/generated": [path.join(rpc, "client/test-generated.ts")],
          "rpc4next-shared": [path.join(workspace, "packages/rpc4next-shared/src/index.ts")],
        },
      },
      include: ["**/*.ts", "**/*.tsx", "next-env.d.ts"],
    }),
  });

  return (script: string, args: string[]) => {
    const result = spawnSync(
      "bun",
      [
        "--bun",
        "--tsconfig-override",
        path.join(directory, "tsconfig.json"),
        path.join(workspace, script),
        ...args,
      ],
      {
        cwd: directory,
        encoding: "utf8",
        timeout: 40_000,
      },
    );
    if (result.error || result.status !== 0)
      throw new Error(
        `${script} ${args.join(" ")} failed\n` +
          String(result.error ?? "") +
          result.stdout +
          result.stderr,
      );
  };
};
