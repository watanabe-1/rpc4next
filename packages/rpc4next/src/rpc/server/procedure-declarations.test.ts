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
import { procedure } from "./index";
export const shared = procedure.use(() => ({ body: "cached" }));
export const contextOnly = procedure.use(() => ({ ctx: { name: "fresh" } }));
export const manyContexts = procedure
${Array.from({ length: 30 }, (_, index) => `.use(() => ({ ctx: { key${index}: "value" } }))`).join("\n")}
  .handle(({ ctx }) => ({ body: ctx.key0 + ctx.key29 }));
export const manyReplacements = procedure.use(() => ({ ctx: { user: { id: "old" }, trace: "retained" } }))
${Array.from({ length: 15 }, () => '.use(() => ({ ctx: { user: { name: "new" } } }))').join("\n")}
  .handle(({ ctx }) => ({ body: ctx.user.name + ctx.trace }));
export const manyOptionalReplacements = procedure.use(() => ({ ctx: { user: { id: "old" } } }))
${Array.from({ length: 10 }, () => ".use((): { ctx: { user?: { name: string } } } => ({ ctx: {} }))").join("\n")}
  .handle(({ ctx }) => ({ body: ctx.user }));
declare const replace: boolean;
export const manyConditionalReplacements = procedure.use(() => ({ ctx: { user: { id: "old" }, trace: "retained" } }))
${Array.from({ length: 20 }, () => '.use(() => replace ? { ctx: { user: { name: "new" } } } : undefined)').join("\n")}
  .handle(({ ctx }) => ({ body: ctx.user, trace: ctx.trace }));
export const manyConditionalAdditions = procedure
${Array.from({ length: 12 }, (_, index) => `.use(() => replace ? { ctx: { key${index}: "value" } } : undefined)`).join("\n")}
  .handle(({ ctx }) => ({ body: ctx }));
export const manyNumericReplacements = procedure.use(() => ({ ctx: { "0": { id: "old" }, trace: "retained" } }))
${Array.from({ length: 12 }, () => '.use(() => replace ? { ctx: { 0: { name: "new" } } } : undefined)').join("\n")}
  .handle(({ ctx }) => ({ body: ctx[0], trace: ctx.trace }));
export const independentConditionalReplacements = procedure.use(() => ({ ctx: {
${Array.from({ length: 20 }, (_, index) => `key${index}: { id: "old" },`).join("\n")}
} }))
${Array.from({ length: 20 }, (_, index) => `.use(() => replace ? { ctx: { key${index}: { name: "new" } } } : undefined)`).join("\n")}
  .handle(({ ctx }) => ({ body: ctx }));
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
