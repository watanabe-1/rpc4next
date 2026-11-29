import type { CliConfig } from "../config.js";
import { createRelativeImportPath } from "../core/path-utils.js";

export const INIT_GENERATED_RPC_PATH = "src/generated/rpc.ts";
export const INIT_BASE_DIR = "app";
export const INIT_PARAMS_FILE = "route-contract.ts";

export type InitConfig = Required<Pick<CliConfig, "baseDir" | "outputPath">> &
  Pick<CliConfig, "paramsFile" | "testManifestOutputPath">;

const DEFAULT_INIT_CONFIG: InitConfig = {
  baseDir: INIT_BASE_DIR,
  outputPath: INIT_GENERATED_RPC_PATH,
  paramsFile: INIT_PARAMS_FILE,
};

const createInitConfig = (config: InitConfig) => `${JSON.stringify(config, null, 2)}\n`;

export const INIT_CONFIG = createInitConfig(DEFAULT_INIT_CONFIG);

export const RPC_CLIENT = `import { createRpcClient } from "rpc4next/client";
import type { PathStructure } from "../generated/rpc";

export const rpc = createRpcClient<PathStructure>("");
`;

export const RPC_ERRORS = `import { createRpcValidationErrorHandler, defineRpcErrors } from "rpc4next/server";
import type { InputTarget, RouteOnError, RouteValidationErrorHandler } from "rpc4next/server";

export const appRpcErrors = defineRpcErrors({});

export const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export const routeOnError = ((error, { response }) => {
  console.error("[rpc4next] Unexpected procedure error", {
    message: getErrorMessage(error),
    error,
  });

  return response.error("INTERNAL_SERVER_ERROR", {
    message: "Internal server error",
  });
}) satisfies RouteOnError<typeof appRpcErrors>;

export const routeOnValidationError = createRpcValidationErrorHandler<
  InputTarget,
  typeof appRpcErrors
>() satisfies RouteValidationErrorHandler<typeof appRpcErrors>;

export const pageOnError = () => {
  throw new Error("Unhandled rpc4next page procedure error.");
};
`;

export const ROUTE_PROCEDURE = `import { createRouteProcedure } from "rpc4next/server";

import { appRpcErrors, routeOnError, routeOnValidationError } from "./errors";

export const appRouteProcedure = createRouteProcedure({
  errors: appRpcErrors,
  onError: routeOnError,
  onValidationError: routeOnValidationError,
});
`;

export const PAGE_PROCEDURE = `import { createPageProcedure } from "rpc4next/server";

import { pageOnError } from "./errors";

export const appPageProcedure = createPageProcedure({
  onError: pageOnError,
});
`;

export const createInitTemplateFiles = (config: InitConfig = DEFAULT_INIT_CONFIG) =>
  [
    {
      path: "rpc4next.config.json",
      content: createInitConfig(config),
    },
    {
      path: "src/lib/rpc-client.ts",
      content: RPC_CLIENT.replace(
        '"../generated/rpc"',
        JSON.stringify(createRelativeImportPath("src/lib/rpc-client.ts", config.outputPath)),
      ),
    },
    {
      path: `${config.baseDir}/_rpc/errors.ts`,
      content: RPC_ERRORS,
    },
    {
      path: `${config.baseDir}/_rpc/route-procedure.ts`,
      content: ROUTE_PROCEDURE,
    },
    {
      path: `${config.baseDir}/_rpc/page-procedure.ts`,
      content: PAGE_PROCEDURE,
    },
  ] as const;

export const INIT_TEMPLATE_FILES = createInitTemplateFiles();
