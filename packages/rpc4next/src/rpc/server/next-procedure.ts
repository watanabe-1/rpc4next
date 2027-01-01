import type { RpcErrorCatalog } from "./error";
import type { ProcedureMiddleware, ProcedureMiddlewareResult, ProcedureResult } from "./procedure";
import { isProcedureResult } from "./procedure-internals";
import type {
  ProcedureDefinition,
  ProcedureInputContract,
  ProcedureInputContracts,
} from "./procedure-types";
import { isStandardSchemaV1 } from "./standard-schema";

// A page can render without a handler. Route terminals always need one.
export type ProcedureCarrier = {
  definition: ProcedureDefinition;
  errorCatalog?: RpcErrorCatalog;
  middlewares: readonly ProcedureMiddleware[];
  handler?: (...args: never[]) => unknown;
  middlewareTerminalResult: unknown;
};

export type HandledProcedureCarrier = ProcedureCarrier & {
  handler: (...args: never[]) => unknown;
};

export type ExecutionMiddleware<TContext> = (
  context: TContext,
) => ProcedureMiddlewareResult | Promise<ProcedureMiddlewareResult>;

// A terminal result wins over any context extension on the same object.
export const applyMiddlewareResult = (
  context: { ctx: Record<string, unknown> },
  value: ProcedureMiddlewareResult,
): Response | ProcedureResult | undefined => {
  if (value instanceof Response || isProcedureResult(value)) return value;
  if (value && typeof value === "object" && "ctx" in value) {
    context.ctx = { ...context.ctx, ...value.ctx };
  }

  return undefined;
};

export type InferProcedureDefinition<TProcedure extends ProcedureCarrier> = TProcedure extends {
  definition: infer TDefinition extends ProcedureDefinition;
}
  ? TDefinition
  : ProcedureDefinition;

type InferProcedureHandler<TProcedure extends ProcedureCarrier> = TProcedure extends {
  handler: infer THandler;
}
  ? THandler
  : never;

export type InferProcedureHandlerContext<TProcedure extends ProcedureCarrier> =
  InferProcedureHandler<TProcedure> extends (context: infer TContext) => unknown ? TContext : never;

export type InferProcedureHandlerResult<TProcedure extends ProcedureCarrier> = TProcedure extends {
  handler: (...args: never[]) => infer TResult;
}
  ? Awaited<TResult>
  : never;

export type ProcedureIsRouteBound<TProcedure extends ProcedureCarrier> =
  InferProcedureDefinition<TProcedure> extends { route: infer TRoute }
    ? Exclude<TRoute, undefined> extends never
      ? false
      : true
    : false;

export type ProcedureHasInputSchema<
  TProcedure extends ProcedureCarrier,
  TTarget extends "json" | "formData",
> =
  InferProcedureDefinition<TProcedure> extends {
    input: ProcedureInputContract<infer TValidationSchema>;
  }
    ? TTarget extends keyof TValidationSchema["input"]
      ? true
      : false
    : false;

export const getOutputSchema = (output: ProcedureDefinition["output"]) => {
  if (output === undefined) return undefined;
  const schema = output?.schema;
  if (!isStandardSchemaV1(schema)) {
    throw new Error("Procedure output contracts must implement Standard Schema V1 when declared.");
  }

  return schema;
};

export const assertInputSchemas = (contracts: ProcedureInputContracts) => {
  if (Object.values(contracts).some((schema) => !isStandardSchemaV1(schema))) {
    throw new Error("Procedure input contracts must implement Standard Schema V1.");
  }
};
