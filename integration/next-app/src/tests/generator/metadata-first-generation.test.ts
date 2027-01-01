import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { readNextRouteTable } from "../../../../../packages/rpc4next-cli/src/cli/core/next-route-table.js";
import { generate } from "../../../../../packages/rpc4next-cli/src/cli/generator.js";
import {
  cleanupTempDir,
  makeTempDir,
  writeTree,
} from "../../../../../packages/rpc4next-cli/src/test-helpers/tmp-dir.js";
import { prepareNextProject } from "./next-project";

describe("first generation with Next.js metadata", () => {
  let directory: string | undefined;
  afterEach(() => cleanupTempDir(directory));

  it("typegens before missing contracts, then generates and typechecks src/app with custom Next settings", () => {
    directory = makeTempDir("rpc4next-first-generation-");
    const run = prepareNextProject(directory);
    writeTree(directory, {
      "next.config.ts":
        'export default { distDir: "custom-output", basePath: "/docs", pageExtensions: ["api.ts", "tsx"] };',
      "src/app/layout.tsx":
        "export default function Layout({children}: {children:React.ReactNode}) {return <html><body>{children}</body></html>}",
      "src/app/page.tsx":
        'import type { Params } from "./route-contract"; export interface RpcContextParams { tenant: string }; export default function Page(_props: { params: Promise<Params> }) {return <div>root</div>}',
      "src/app/api/[id]/route.api.ts":
        'import type { Params } from "./route-contract"; export async function GET(_request:Request, context:{params:Promise<Params>}) {return Response.json(await context.params)}',
    });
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
