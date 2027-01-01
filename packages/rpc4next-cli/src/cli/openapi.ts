import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

import { resolveOpenApiOutput, saveOpenApiDocument } from "./openapi-file.js";

// Resolve Next from the application. Its instrumentation hook runs in the
// server module graph, including aliases, TypeScript and server-only imports.
async function prepareNext(signal: AbortSignal) {
  const dir = process.cwd();
  const requireFromApp = createRequire(path.join(dir, "package.json"));
  try {
    requireFromApp.resolve("next");
  } catch (cause) {
    throw new Error("Install Next.js in the application and run rpc4next openapi from its root.", {
      cause,
    });
  }
  const next = requireFromApp("next") as typeof import("next").default;
  const app = next({ dev: true, dir, hostname: "127.0.0.1", port: 0 });
  // On timeout the CLI exits with the startup diagnostic even if close also stalls.
  const stop = () => {
    void app.close().catch(() => {});
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    await app.prepare();
  } finally {
    signal.removeEventListener("abort", stop);
    if (!signal.aborted) await app.close();
  }
}

export async function exportOpenApi(filename: string, check: boolean, prepare = prepareNext) {
  const output = resolveOpenApiOutput(filename);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "rpc4next-openapi-"));
  const temporary = path.join(directory, "openapi.json");
  const previous = process.env.RPC4NEXT_OPENAPI_OUTPUT;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    process.env.RPC4NEXT_OPENAPI_OUTPUT = temporary;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(
          new Error(
            "Next.js startup timed out after 120 seconds. Check instrumentation.ts and application imports.",
          ),
        );
        controller.abort();
      }, 120_000);
    });
    await Promise.race([prepare(controller.signal), timeout]);
    if (!fs.existsSync(temporary)) {
      throw new Error(
        "No document received. Configure instrumentation.ts to write createOpenApiDocument() to RPC4NEXT_OPENAPI_OUTPUT during Node.js startup.",
      );
    }
    saveOpenApiDocument(output, fs.readFileSync(temporary, "utf8"), check);
  } finally {
    clearTimeout(timer);
    if (previous === undefined) delete process.env.RPC4NEXT_OPENAPI_OUTPUT;
    else process.env.RPC4NEXT_OPENAPI_OUTPUT = previous;
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
