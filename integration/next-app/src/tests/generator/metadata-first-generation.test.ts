import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

import { readNextRouteTable } from "../../../../../packages/rpc4next-cli/src/cli/core/next-route-table.js";
import { generate } from "../../../../../packages/rpc4next-cli/src/cli/generator.js";
import {
  cleanupTempDir,
  makeTempDir,
  writeTree,
} from "../../../../../packages/rpc4next-cli/src/test-helpers/tmp-dir.js";

const workspace = fileURLToPath(new URL("../../../../../", import.meta.url));
describe("first generation with Next.js metadata", () => {
  let directory: string | undefined;
  afterEach(() => cleanupTempDir(directory));

  it("typegens before missing contracts, then generates and typechecks src/app with custom Next settings", () => {
    directory = makeTempDir("rpc4next-first-generation-");
    fs.symlinkSync(
      path.join(workspace, "node_modules"),
      path.join(directory, "node_modules"),
      process.platform === "win32" ? "junction" : "dir",
    );
    writeTree(directory, {
      "package.json": JSON.stringify({
        private: true,
        type: "module",
        dependencies: { next: "16.4.6", react: "19.3.1", "react-dom": "19.3.1" },
      }),
      "next.config.ts":
        'export default { distDir: "custom-output", basePath: "/docs", pageExtensions: ["api.ts", "tsx"] };',
      "src/app/layout.tsx":
        "export default function Layout({children}: {children:React.ReactNode}) {return <html><body>{children}</body></html>}",
      "src/app/page.tsx":
        'import type { Params } from "./route-contract"; export interface RpcContextParams { tenant: string }; export default function Page(_props: { params: Promise<Params> }) {return <div>root</div>}',
      "src/app/api/[id]/route.api.ts":
        'import type { Params } from "./route-contract"; export async function GET(_request:Request, context:{params:Promise<Params>}) {return Response.json(await context.params)}',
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
            "rpc4next/server/generated": [
              path.join(workspace, "packages/rpc4next/src/rpc/server/generated.ts"),
            ],
            "rpc4next/client/generated": [
              path.join(workspace, "packages/rpc4next/src/rpc/client/generated.ts"),
            ],
            "rpc4next-shared": [path.join(workspace, "packages/rpc4next-shared/src/index.ts")],
          },
        },
        include: ["**/*.ts", "**/*.tsx", "next-env.d.ts"],
      }),
    });
    const run = (script: string, args: string[]) => {
      const result = spawnSync("bun", ["--bun", path.join(workspace, script), ...args], {
        cwd: directory,
        encoding: "utf8",
        timeout: 40_000,
      });
      if (result.error || result.status !== 0)
        throw new Error(String(result.error ?? "") + result.stdout + result.stderr);
    };
    const contract = path.join(directory, "src/app/api/[id]/route-contract.ts");
    run("node_modules/next/dist/bin/next", ["typegen"]);
    expect(fs.existsSync(contract)).toBe(false);
    const baseDir = path.join(directory, "src/app");
    expect(readNextRouteTable(baseDir).map((route) => route.pathname)).toEqual(["/", "/api/[id]"]);
    generate({
      baseDir,
      outputPath: path.join(directory, "rpc.ts"),
      paramsFileName: "route-contract.ts",
      logger: { info: () => {}, success: () => {}, error: () => {} },
    });
    expect(fs.readFileSync(contract, "utf8")).toContain(
      'ProcedureRouteContract<"/api/[id]", UrlParams, ContextParams>',
    );
    expect(fs.readFileSync(path.join(baseDir, "route-contract.ts"), "utf8")).toContain(
      'export type ContextParams = import("./page").RpcContextParams',
    );
    run("node_modules/typescript/bin/tsc", ["--noEmit"]);
    fs.rmSync(path.join(directory, "src/app/api/[id]/route.api.ts"));
    run("node_modules/next/dist/bin/next", ["typegen"]);
    expect(readNextRouteTable(baseDir).map((route) => route.pathname)).toEqual(["/"]);
    generate({
      baseDir,
      outputPath: path.join(directory, "rpc.ts"),
      paramsFileName: "route-contract.ts",
      logger: { info: () => {}, success: () => {}, error: () => {} },
    });
    expect(fs.existsSync(contract)).toBe(false);
    run("node_modules/typescript/bin/tsc", ["--noEmit"]);
  }, 60_000);
});
