import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  createRelativeImportPath,
  isPathWithin,
  relativeFromRoot,
  toPosixPath,
} from "./path-utils.js";

describe("createRelativeImportPath", () => {
  it("should return a relative path between two files", () => {
    const outputFile = "/project/src/components/Button.js";
    const inputFile = "/project/src/utils/helpers.ts";

    const result = createRelativeImportPath(outputFile, inputFile);
    expect(result).toBe("../utils/helpers");
  });

  it("should handle same directory paths", () => {
    const outputFile = "/project/src/components/Button.ts";
    const inputFile = "/project/src/components/Modal.ts";

    const result = createRelativeImportPath(outputFile, inputFile);
    expect(result).toBe("./Modal");
  });

  it("should handle deeper directory structures", () => {
    const outputFile = "/project/src/views/dashboard/index.tsx";
    const inputFile = "/project/src/utils/api.ts";

    const result = createRelativeImportPath(outputFile, inputFile);
    expect(result).toBe("../../utils/api");
  });

  it("should normalize Windows-style backslashes", () => {
    const winRelative = path.win32.relative;
    const winDirname = path.win32.dirname;
    vi.spyOn(path, "relative").mockImplementation((from, to) => {
      return winRelative(from, to);
    });
    vi.spyOn(path, "dirname").mockImplementation((path) => {
      return winDirname(path);
    });

    const outputFile = "C:\\project\\src\\components\\Button.ts";
    const inputFile = "C:\\project\\src\\utils\\helpers.ts";

    const result = createRelativeImportPath(outputFile, inputFile);
    expect(result).toBe("../utils/helpers");
  });
});

describe("toPosixPath", () => {
  it("converts backslashes to forward slashes", () => {
    expect(toPosixPath("foo\\bar\\baz")).toBe("foo/bar/baz");
  });

  it("returns the same string if there are no backslashes", () => {
    expect(toPosixPath("foo/bar/baz")).toBe("foo/bar/baz");
  });

  it("handles empty string", () => {
    expect(toPosixPath("")).toBe("");
  });

  it("handles mixed slashes", () => {
    expect(toPosixPath("foo/bar\\baz")).toBe("foo/bar/baz");
  });

  it("handles repeated backslashes", () => {
    expect(toPosixPath("foo\\\\bar\\\\baz")).toBe("foo//bar//baz");
  });
});

describe("relativeFromRoot", () => {
  it("returns correct relative path from project root", () => {
    const mockCwd = "/Users/example/project";
    const targetPath = "/Users/example/project/src/utils/file.ts";

    vi.spyOn(process, "cwd").mockReturnValue(mockCwd);

    const result = relativeFromRoot(targetPath);
    expect(toPosixPath(result)).toBe("src/utils/file.ts");

    vi.restoreAllMocks();
  });

  it('returns "../" when file is outside the cwd', () => {
    const mockCwd = "/Users/example/project";
    const targetPath = "/Users/example";

    vi.spyOn(process, "cwd").mockReturnValue(mockCwd);

    const result = relativeFromRoot(targetPath);
    expect(toPosixPath(result)).toBe("..");

    vi.restoreAllMocks();
  });
});

describe("isPathWithin", () => {
  it.each([
    [".", true],
    ["generated/rpc.ts", true],
    ["..generated/rpc.ts", true],
    ["..manifests/rpc.ts", true],
    ["...cache/rpc.ts", true],
    ["generated/..nested/rpc.ts", true],
    ["generated/../..generated/rpc.ts", true],
    ["..", false],
    ["../outside.ts", false],
    ["../project-sibling/rpc.ts", false],
    ["generated/../../outside.ts", false],
  ])("checks %s against its base directory: %s", (target, expected) => {
    const baseDir = path.resolve("project");

    expect(isPathWithin(path.resolve(baseDir, target), baseDir)).toBe(expected);
  });

  it.skipIf(process.platform !== "win32")("rejects paths on another drive or UNC share", () => {
    expect(isPathWithin("D:\\project\\rpc.ts", "C:\\project")).toBe(false);
    expect(isPathWithin("\\\\server\\other\\rpc.ts", "\\\\server\\project")).toBe(false);
  });
});
