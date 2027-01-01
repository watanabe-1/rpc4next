import chokidar from "chokidar";
import fs from "node:fs";
import path from "node:path";

import { ROUTE_CONTRACT_GENERATED_MARKER } from "./core/generate-path-structure.js";
import { metadataRevision, readNextRouteTable } from "./core/next-route-table.js";
import { relativeFromRoot } from "./core/path-utils.js";
import { debounceOnceRunningWithTrailing } from "./debounce.js";
import type { Logger } from "./types.js";

export type WatcherDisposer = () => Promise<void>;

const WATCH_INTERVAL_MS = 300;
const isSourceFile = (file: string) => /\.[cm]?[jt]sx?$/.test(file);
const isGeneratedFile = (file: string) =>
  fs.readFileSync(file, "utf8").startsWith(ROUTE_CONTRACT_GENERATED_MARKER);

const shouldRegenerate = (event: string, file: string) => {
  if (event === "addDir" || event === "unlinkDir") return true;
  if (!isSourceFile(file)) return false;

  try {
    return !isGeneratedFile(file);
  } catch {
    // Deleted files still invalidate output.
    return true;
  }
};

// Inventory source identities, without interpreting Next.js routing conventions.
export const sourceInventory = (baseDir: string) => {
  const files: string[] = [];
  let changedAt = 0n;
  const visit = (directory: string) => {
    const stat = fs.statSync(directory, { bigint: true });
    if (stat.mtimeNs > changedAt) changedAt = stat.mtimeNs;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory() && entry.name !== "node_modules") visit(file);
      else if (entry.isFile() && isSourceFile(entry.name) && !isGeneratedFile(file)) {
        files.push(file);
        const sourceStat = fs.statSync(file, { bigint: true });
        if (sourceStat.birthtimeNs > changedAt) changedAt = sourceStat.birthtimeNs;
      }
    }
  };
  visit(baseDir);

  return { key: JSON.stringify(files.sort()), changedAt };
};

export const setupWatcher = (
  baseDir: string,
  onGenerate: () => Promise<void> | void,
  logger: Logger,
): WatcherDisposer => {
  logger.info(relativeFromRoot(baseDir), { event: "watch" });
  let ready = false;
  let closed = false;
  let published: { inventory: string; revision: string } | undefined;
  let active: Promise<void> | undefined;
  let lastError: string | undefined;
  let closePromise: Promise<void> | undefined;
  let dirty = true;

  const attempt = async () => {
    try {
      const revision = metadataRevision(baseDir, true);
      if (!dirty && published?.revision === revision.key) return;
      const inventory = sourceInventory(baseDir);
      if (published?.inventory !== inventory.key && revision.completedAt < inventory.changedAt) {
        throw new Error(
          "Waiting for Next.js to update metadata after source additions, removals or moves.",
        );
      }
      readNextRouteTable(baseDir);
      await onGenerate();
      if (
        metadataRevision(baseDir, true).key !== revision.key ||
        sourceInventory(baseDir).key !== inventory.key
      ) {
        dirty = true;

        return;
      }
      published = { inventory: inventory.key, revision: revision.key };
      dirty = false;
      lastError = undefined;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message !== lastError) logger.info(message, { event: "waiting" });
      lastError = message;
    }
  };
  const run = () => {
    if (closed || !ready || active) return;
    active = attempt().finally(() => {
      active = undefined;
    });
  };
  const debounced = debounceOnceRunningWithTrailing(run, WATCH_INTERVAL_MS);
  const watcher = chokidar.watch(baseDir, {
    ignoreInitial: true,
    backend: process.platform === "win32" ? "polling" : "auto",
  });
  watcher.on("all", (event, file) => {
    if (closed || !shouldRegenerate(event, file)) return;
    dirty = true;
    logger.info(relativeFromRoot(file), { event });
    if (ready) debounced();
  });
  watcher.on("ready", () => {
    ready = true;
    debounced();
  });
  watcher.on("error", (error) => logger.error(`Watcher error: ${String(error)}`));
  // Next can replace its files or change the active output directory. Resolve it
  // on every poll rather than retaining handles to one .next location.
  const timer = setInterval(run, WATCH_INTERVAL_MS);
  const cleanup = (): Promise<void> => {
    if (!closePromise) {
      closed = true;
      clearInterval(timer);
      debounced.cancel();
      process.off("SIGINT", handleSignal);
      process.off("SIGTERM", handleSignal);
      closePromise = watcher.close().then(async () => {
        await active;
        logger.info("Watcher closed.", { event: "watch" });
      });
    }

    return closePromise;
  };
  const handleSignal = () => {
    void cleanup();
  };
  process.on("SIGINT", handleSignal);
  process.on("SIGTERM", handleSignal);

  return cleanup;
};
