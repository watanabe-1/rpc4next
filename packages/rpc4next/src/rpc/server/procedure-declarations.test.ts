import path from "node:path";
import { fileURLToPath } from "node:url";
import { API } from "typescript/unstable/sync";
import { describe, expect, it } from "vitest";

describe("procedure declaration exports", () => {
  it("can name metadata in declarations for exported terminal middleware", () => {
    const directory = path.dirname(fileURLToPath(import.meta.url));
    const fileName = path.join(directory, "virtual-procedure-export.ts");
    const configName = path.join(directory, "virtual-procedure-export.json");
    const source = `
import { procedure } from "./procedure";
export const shared = procedure.use(() => ({ body: "cached" }));
export const contextOnly = procedure.use(() => ({ ctx: { name: "fresh" } }));
`;
    const normalize = (name: string) => path.resolve(name).replaceAll("\\", "/").toLowerCase();
    const files = new Map([
      [normalize(fileName), source],
      [
        normalize(configName),
        JSON.stringify({
          extends: path.resolve(directory, "../../../tsconfig.json"),
          compilerOptions: {
            rootDir: path.resolve(directory, ".."),
            composite: false,
            noEmit: false,
            declaration: true,
            emitDeclarationOnly: true,
          },
          files: [path.basename(fileName)],
          include: [],
          references: [],
        }),
      ],
    ]);
    const api = new API({
      cwd: process.cwd(),
      fs: {
        readFile: (name) => files.get(normalize(name)),
        fileExists: (name) => (files.has(normalize(name)) ? true : undefined),
      },
    });
    try {
      const snapshot = api.updateSnapshot({ openProjects: [configName] });
      const project = snapshot.getProject(configName);
      expect(project).toBeDefined();
      expect(project?.program.getSyntacticDiagnostics(fileName)).toEqual([]);
      expect(project?.program.getSemanticDiagnostics(fileName)).toEqual([]);
      expect(project?.program.getDeclarationDiagnostics(fileName)).toEqual([]);
      snapshot.dispose();
    } finally {
      api.close();
    }
  });
});
