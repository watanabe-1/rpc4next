import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

import { resolveOpenApiOutput, saveOpenApiDocument } from "./openapi-file.js";

// Resolve Next from the application. Its instrumentation hook runs in the
// server module graph, including aliases, TypeScript and server-only imports.
async function prepareNext() {
  const dir = process.cwd();
  const requireFromApp = createRequire(path.join(dir, "package.json"));
  const next = requireFromApp("next") as typeof import("next").default;
  const app = next({ dev: true, dir, hostname: "127.0.0.1", port: 0 });
  try {
    await app.prepare();
  } finally {
    await app.close();
  }
}

export async function exportOpenApi(filename: string, check: boolean, prepare = prepareNext) {
  const output = resolveOpenApiOutput(filename);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "rpc4next-openapi-"));
  const temporary = path.join(directory, "openapi.json");
  const previous = process.env.RPC4NEXT_OPENAPI_OUTPUT;
  try {
    process.env.RPC4NEXT_OPENAPI_OUTPUT = temporary;
    await prepare();
    if (!fs.existsSync(temporary)) {
      throw new Error(
        "No document received. Configure instrumentation.ts to write createOpenApiDocument() to RPC4NEXT_OPENAPI_OUTPUT during Node.js startup.",
      );
    }
    saveOpenApiDocument(output, fs.readFileSync(temporary, "utf8"), check);
  } finally {
    if (previous === undefined) delete process.env.RPC4NEXT_OPENAPI_OUTPUT;
    else process.env.RPC4NEXT_OPENAPI_OUTPUT = previous;
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
