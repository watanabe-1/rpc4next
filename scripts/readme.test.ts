import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));
const repository = "https://github.com/watanabe-1/rpc4next/blob/main/";
const guide = fs.readFileSync(path.join(root, "README.md"), "utf8").replaceAll("\r\n", "\n");
const prose = guide.replace(/^```[^\n]*\n[\s\S]*?^```$/gm, "").replace(/`[^`\n]+`/g, "");
const links = [...prose.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]);

describe("README shared by the npm packages", () => {
  it("keeps section links navigable", () => {
    const headings = [...guide.matchAll(/^#{1,6} (.+)$/gm)].map((match) =>
      match[1]
        .toLowerCase()
        .replace(/[^a-z0-9 -]/g, "")
        .replaceAll(" ", "-"),
    );
    const anchors = links.filter((link) => link.startsWith("#")).map((link) => link.slice(1));
    expect(anchors).toContain("quick-start");
    expect(anchors.filter((name) => !headings.includes(name))).toEqual([]);
  });

  it("links to repository files using URLs that work outside the checkout", () => {
    expect(links.filter((link) => !/^(#|https?:\/\/)/.test(link))).toEqual([]);
    const files = links
      .filter((link) => link.startsWith(repository))
      .map((link) => decodeURIComponent(link.slice(repository.length).split("#")[0]));
    expect(files).toContain("integration/next-app/README.md");
    expect(files.filter((file) => !fs.existsSync(path.join(root, file)))).toEqual([]);
  });
});
