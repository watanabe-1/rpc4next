import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  cleanupTempDir,
  makeTempDir,
  writeTree,
} from "../../../../../packages/rpc4next-cli/src/test-helpers/tmp-dir.js";
import { prepareNextProject, workspace } from "./next-project";

const route = "app/api/users/[userId]/route.ts";
const page = "app/user-demo/page.tsx";

const readQuickStart = () => {
  const readme = fs
    .readFileSync(path.join(workspace, "README.md"), "utf8")
    .replaceAll("\r\n", "\n");
  const section = readme.split(/^## Quick Start$/m)[1]?.split(/^## /m)[0];
  if (!section) throw new Error("Missing README Quick Start section");

  const blocks = [...section.matchAll(/^```(ts|tsx)\n([\s\S]*?)\n```$/gm)];
  const example = (language: string, file: string) => {
    const matches = blocks.filter(
      ([, lang, body]) => lang === language && body.startsWith(`// ${file}\n`),
    );
    if (matches.length !== 1) throw new Error(`Expected one Quick Start example for ${file}`);

    return matches[0][2];
  };

  return { [route]: example("ts", route), [page]: example("tsx", page) };
};

describe("README Quick Start", () => {
  it("typechecks the route and page after init and regeneration", () => {
    const examples = readQuickStart();
    const directory = makeTempDir("rpc4next-quick-start-");
    try {
      const run = prepareNextProject(directory);
      const cli = "packages/rpc4next-cli/src/cli/index.ts";
      writeTree(directory, {
        "app/layout.tsx":
          "export default function Layout({children}: {children:React.ReactNode}) {return <html><body>{children}</body></html>}",
        "app/page.tsx": "export default function Home() {return <main>Home</main>}",
      });
      run("node_modules/next/dist/bin/next", ["typegen"]);
      run(cli, ["init"]);

      writeTree(directory, { [route]: examples[route] });
      run("node_modules/next/dist/bin/next", ["typegen"]);
      run(cli, []);
      expect(fs.existsSync(path.join(directory, "app/api/users/[userId]/route-contract.ts"))).toBe(
        true,
      );

      writeTree(directory, { [page]: examples[page] });
      run("node_modules/next/dist/bin/next", ["typegen"]);
      run(cli, []);
      expect(fs.readFileSync(path.join(directory, "src/generated/rpc.ts"), "utf8")).toContain(
        "user-demo",
      );
      run("node_modules/typescript/bin/tsc", ["--strict", "--noEmit"]);
    } finally {
      cleanupTempDir(directory);
    }
  }, 60_000);
});
