import chokidar, { type FSWatcher } from "chokidar";
import { EventEmitter } from "node:events";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cleanupTempDir, makeTempDir, writeTree } from "../test-helpers/tmp-dir.js";
import { ROUTE_CONTRACT_GENERATED_MARKER } from "./core/generate-path-structure.js";
import { setupWatcher, type WatcherDisposer } from "./watcher.js";

const metadata = vi.hoisted(() => ({
  metadataRevision: vi.fn<() => { key: string; completedAt: bigint }>(),
  readNextRouteTable: vi.fn<() => unknown[]>(),
}));
vi.mock("./core/next-route-table.js", () => metadata);

class FakeWatcher extends EventEmitter {
  close = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
}

describe("metadata watch lifecycle", () => {
  let directory: string;
  let watcher: FakeWatcher;
  let dispose: WatcherDisposer;
  const generate = vi.fn<() => void>();
  const logger = {
    info: vi.fn<(...args: unknown[]) => void>(),
    error: vi.fn<(...args: unknown[]) => void>(),
    success: vi.fn<(...args: unknown[]) => void>(),
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    directory = makeTempDir();
    writeTree(directory, { app: { "route.api.ts": "export const GET = () => new Response();" } });
    watcher = new FakeWatcher();
    vi.spyOn(chokidar, "watch").mockReturnValue(watcher as unknown as FSWatcher);
    metadata.metadataRevision.mockReturnValue({ key: "complete-1", completedAt: 2n ** 100n });
    metadata.readNextRouteTable.mockReturnValue([]);
    generate.mockImplementation(() => {});
    dispose = setupWatcher(path.join(directory, "app"), generate, logger);
    watcher.emit("ready");
  });
  afterEach(async () => {
    await dispose();
    vi.useRealTimers();
    vi.restoreAllMocks();
    cleanupTempDir(directory);
  });
  it("waits for initial metadata and retries when output becomes available", async () => {
    metadata.metadataRevision.mockImplementation(() => {
      throw new Error("incomplete");
    });
    await vi.advanceTimersByTimeAsync(900);
    expect(generate).not.toHaveBeenCalled();
    metadata.metadataRevision.mockReturnValue({ key: "complete-1", completedAt: 2n ** 100n });
    await vi.advanceTimersByTimeAsync(900);
    expect(generate).toHaveBeenCalledTimes(1);
  });
  it("ignores generated contracts and non-source changes after publishing", async () => {
    await vi.advanceTimersByTimeAsync(900);
    writeTree(directory, { app: { "route-contract.ts": ROUTE_CONTRACT_GENERATED_MARKER } });
    watcher.emit("all", "change", path.join(directory, "app", "route-contract.ts"));
    watcher.emit("all", "change", path.join(directory, "app", "notes.md"));
    await vi.advanceTimersByTimeAsync(900);
    expect(generate).toHaveBeenCalledTimes(1);
  });
  it("regenerates when the marker is only a prefix of the first line", async () => {
    await vi.advanceTimersByTimeAsync(900);
    writeTree(directory, { app: { "route.api.ts": `${ROUTE_CONTRACT_GENERATED_MARKER} example` } });
    watcher.emit("all", "change", path.join(directory, "app", "route.api.ts"));
    await vi.advanceTimersByTimeAsync(900);
    expect(generate).toHaveBeenCalledTimes(2);
  });
  it("regenerates for source-only HTTP export changes", async () => {
    await vi.advanceTimersByTimeAsync(900);
    writeTree(directory, { app: { "route.api.ts": "export const POST = () => new Response();" } });
    watcher.emit("all", "change", path.join(directory, "app", "route.api.ts"));
    await vi.advanceTimersByTimeAsync(900);
    expect(generate).toHaveBeenCalledTimes(2);
  });
  it("preserves output during partial metadata updates and responds to active output changes", async () => {
    await vi.advanceTimersByTimeAsync(900);
    metadata.readNextRouteTable.mockImplementation(() => {
      throw new Error("partial validator");
    });
    metadata.metadataRevision.mockReturnValue({ key: "partial-2", completedAt: 2n ** 100n });
    await vi.advanceTimersByTimeAsync(900);
    expect(generate).toHaveBeenCalledTimes(1);
    metadata.readNextRouteTable.mockReturnValue([]);
    metadata.metadataRevision.mockReturnValue({ key: "custom-dev-2", completedAt: 2n ** 100n });
    await vi.advanceTimersByTimeAsync(900);
    expect(generate).toHaveBeenCalledTimes(2);
  });
  it("waits for completed metadata after adding a source even if URLs are unchanged", async () => {
    await vi.advanceTimersByTimeAsync(900);
    writeTree(directory, { app: { "page.tsx": "export default function Page() {}" } });
    metadata.metadataRevision.mockReturnValue({ key: "complete-1", completedAt: 0n });
    watcher.emit("all", "add", path.join(directory, "app", "page.tsx"));
    await vi.advanceTimersByTimeAsync(900);
    expect(generate).toHaveBeenCalledTimes(1);
    metadata.metadataRevision.mockReturnValue({ key: "complete-2", completedAt: 2n ** 100n });
    await vi.advanceTimersByTimeAsync(900);
    expect(generate).toHaveBeenCalledTimes(2);
  });
  it("retries failed generation and cancels pending work on disposal", async () => {
    generate.mockImplementationOnce(() => {
      throw new Error("source parse failure");
    });
    await vi.advanceTimersByTimeAsync(900);
    expect(generate).toHaveBeenCalledTimes(2);
    const first = dispose();
    expect(dispose()).toBe(first);
    await first;
    watcher.emit("all", "change", path.join(directory, "app", "route.api.ts"));
    await vi.advanceTimersByTimeAsync(1500);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(watcher.close).toHaveBeenCalledTimes(1);
  });
});
