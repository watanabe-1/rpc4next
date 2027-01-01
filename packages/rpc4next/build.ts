import { buildLibrary } from "../build-utils";

await buildLibrary(["src/rpc/**/*.ts", "!src/**/types.ts", "!src/**/*-types.ts"]);
