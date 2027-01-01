import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import { cleanupTempDir, makeTempDir } from "../test-helpers/tmp-dir.js";
import { exportOpenApi } from "./openapi.js";

describe("OpenAPI server startup", () => {
  it("cancels a stalled startup and removes its temporary output", async () => {
    const original = process.cwd();
    const project = makeTempDir();
    const stop = vi.fn<() => void>();
    let temporary = "";
    try {
      process.chdir(project);
      vi.useFakeTimers();
      vi.stubEnv("RPC4NEXT_OPENAPI_OUTPUT", undefined);
      const result = exportOpenApi("openapi.json", false, async (signal) => {
        temporary = process.env.RPC4NEXT_OPENAPI_OUTPUT ?? "";
        signal.addEventListener("abort", stop);
        await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve()));
      });
      expect(fs.existsSync(path.dirname(temporary))).toBe(true);
      vi.advanceTimersByTime(120_000);
      await expect(result).rejects.toThrow(/startup timed out/);
      expect(stop).toHaveBeenCalledOnce();
      expect(process.env.RPC4NEXT_OPENAPI_OUTPUT).toBeUndefined();
      expect(fs.existsSync(path.dirname(temporary))).toBe(false);
      expect(fs.readdirSync(project)).toEqual([]);
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
      process.chdir(original);
      cleanupTempDir(project);
    }
  });
});
