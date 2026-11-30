import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const nextCli = require.resolve("next/dist/bin/next");
const nodeModules = fileURLToPath(new URL("../node_modules", import.meta.url));

// Run Next on Node even when the CLI under test uses an older Bun runtime.
export const generateNextTypes = (directory: string) => {
  const result = spawnSync("node", [nextCli, "typegen", directory], {
    cwd: directory,
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
};

export const setupNextFixture = (directory: string) => {
  fs.writeFileSync(path.join(directory, "package.json"), '{"private":true}');
  fs.symlinkSync(nodeModules, path.join(directory, "node_modules"), "junction");
  fs.mkdirSync(path.join(directory, "app"), { recursive: true });
  // Keep a page after the final Route Handler is removed.
  fs.writeFileSync(
    path.join(directory, "app/page.tsx"),
    "export default function Page() { return null; }\n",
  );
  generateNextTypes(directory);
};
