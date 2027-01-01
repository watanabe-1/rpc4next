import type { NextResponse } from "next/server";
import type { HttpMethod } from "rpc4next-shared";

import type { DefaultRpcErrorCatalog, RpcErrorCatalog } from "./error";
import type { RpcMeta } from "./meta";
import type { ProcedurePageInputOptions, ProcedurePageInputTarget } from "./next-page";
import type { ProcedureResult } from "./procedure";
import type {
  MergeProcedureDefinition,
  ProcedureDefinition,
  ProcedureInputContract,
  ProcedureInputOptions,
  ProcedureInputTarget,
  ProcedureOutputContract,
  ProcedureRouteBinding,
  ProcedureRouteContract,
  ProcedureValidationErrorHandlerResult,
  ProcedureValidationErrorResponseMap,
} from "./procedure-types";
import type { ValidationSchema } from "./route-types";
import type { StandardSchemaV1 } from "./standard-schema";
import type { ResponseHelpers } from "./types";

type RouteContextResponseHelpers = ResponseHelpers;

const procedureStepsSymbol = Symbol("procedure steps");
type ProcedureStep = { target: ProcedureInputTarget } | { middleware: number };
type OrderedDefinition = ProcedureDefinition & {
  [procedureStepsSymbol]?: readonly ProcedureStep[];
};

// Fallback order for contracts supplied outside the builder.
const inputTargets = ["params", "query", "json", "formData", "headers", "cookies"] as const;

export const getProcedureSteps = (
  definition: OrderedDefinition,
  middlewareCount = 0,
): readonly ProcedureStep[] => {
  const steps = [...(definition[procedureStepsSymbol] ?? [])];
  const recorded = new Set<ProcedureInputTarget | number>();
  for (const step of steps) {
    recorded.add("target" in step ? step.target : step.middleware);
  }

  for (const target of inputTargets) {
    if (definition.input?.contracts?.[target] && !recorded.has(target)) steps.push({ target });
  }
  for (let middleware = 0; middleware < middlewareCount; middleware++) {
    if (!recorded.has(middleware)) steps.push({ middleware });
  }

  return steps;
};

export const withProcedureStep = <T extends OrderedDefinition>(
  definition: T,
  step: ProcedureStep,
): T => ({
  ...definition,
  [procedureStepsSymbol]: [...(definition[procedureStepsSymbol] ?? []), step],
});

export const withProcedureMethod = <
  TDefinition extends ProcedureDefinition,
  TMethod extends HttpMethod,
>(
  definition: TDefinition,
  method: TMethod,
): MergeProcedureDefinition<TDefinition, { method: TMethod }> => {
  return {
    ...definition,
    method,
  } as MergeProcedureDefinition<TDefinition, { method: TMethod }>;
};

export const withProcedureMeta = <TDefinition extends ProcedureDefinition, TMeta extends RpcMeta>(
  definition: TDefinition,
  meta: TMeta,
): MergeProcedureDefinition<TDefinition, { meta: TMeta }> => {
  return {
    ...definition,
    meta,
  } as MergeProcedureDefinition<TDefinition, { meta: TMeta }>;
};

export const withProcedureRouteBinding = <
  TDefinition extends ProcedureDefinition,
  TRouteContract extends ProcedureRouteContract,
>(
  definition: TDefinition,
  routeContract: TRouteContract,
): MergeProcedureDefinition<
  TDefinition,
  {
    route: ProcedureRouteBinding<TRouteContract["pathname"], TRouteContract["params"]>;
  }
> => {
  if (definition.route) {
    throw new Error("Procedure route binding has already been declared.");
  }

  return {
    ...definition,
    route: {
      pathname: routeContract.pathname,
      params: routeContract.params,
    },
  } as MergeProcedureDefinition<
    TDefinition,
    {
      route: ProcedureRouteBinding<TRouteContract["pathname"], TRouteContract["params"]>;
    }
  >;
};

export const withProcedureOutput = <
  TDefinition extends ProcedureDefinition,
  TOutput,
  TSchema,
  TInput,
>(
  definition: TDefinition,
  schema?: TSchema,
): MergeProcedureDefinition<
  TDefinition,
  {
    output: ProcedureOutputContract<TOutput, TInput>;
  }
> => {
  if (definition.output) {
    throw new Error("Procedure output contract has already been declared.");
  }

  return {
    ...definition,
    output: {
      schema,
    },
  } as MergeProcedureDefinition<
    TDefinition,
    {
      output: ProcedureOutputContract<TOutput, TInput>;
    }
  >;
};

export const withProcedureInputContract = <
  TDefinition extends ProcedureDefinition,
  TValidationSchema extends ValidationSchema,
  TValidationErrorResponses extends ProcedureValidationErrorResponseMap,
  TTarget extends ProcedureInputTarget,
  TSchema extends StandardSchemaV1,
  TValue = unknown,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
>(
  definition: TDefinition,
  target: TTarget,
  schema: TSchema,
  options?: ProcedureInputOptions<
    TTarget,
    TValue,
    ProcedureValidationErrorHandlerResult,
    TErrorCatalog
  >,
  pageOptions?: ProcedurePageInputOptions<Extract<TTarget, ProcedurePageInputTarget>, TValue>,
): MergeProcedureDefinition<
  TDefinition,
  {
    input: ProcedureInputContract<TValidationSchema, TValidationErrorResponses> & {
      contracts: NonNullable<TDefinition["input"]>["contracts"] & Record<TTarget, TSchema>;
    };
  }
> => {
  if (definition.input?.contracts?.[target]) {
    throw new Error(`Procedure input contract for "${target}" has already been declared.`);
  }

  if (
    (target === "json" && definition.input?.contracts?.formData) ||
    (target === "formData" && definition.input?.contracts?.json)
  ) {
    throw new Error(
      "Procedure body contracts are mutually exclusive; use either .json(schema) or .formData(schema), not both.",
    );
  }

  return {
    ...definition,
    input: {
      contracts: {
        ...definition.input?.contracts,
        [target]: schema,
      },
      options: {
        ...definition.input?.options,
        ...(options === undefined ? {} : { [target]: options }),
      },
      pageOptions: {
        ...definition.input?.pageOptions,
        ...(pageOptions === undefined ? {} : { [target]: pageOptions }),
      },
      validationErrorResponses: {
        ...definition.input?.validationErrorResponses,
      } as TValidationErrorResponses,
      validationSchema: {
        ...(definition.input?.validationSchema ?? {
          input: {},
          output: {},
        }),
      } as TValidationSchema,
    },
  } as unknown as MergeProcedureDefinition<
    TDefinition,
    {
      input: ProcedureInputContract<TValidationSchema, TValidationErrorResponses> & {
        contracts: NonNullable<TDefinition["input"]>["contracts"] & Record<TTarget, TSchema>;
      };
    }
  >;
};

// Detect explicit middleware responses; final handlers may also return an empty result.
export const isProcedureResult = (value: unknown): value is ProcedureResult => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return "status" in value || "headers" in value || "body" in value || "redirect" in value;
};

export const normalizeProcedureResult = (
  routeContext: RouteContextResponseHelpers,
  result: Response | NextResponse | ProcedureResult,
) => {
  if (result instanceof Response) {
    return result;
  }

  if (result.redirect !== undefined) {
    return routeContext.redirect(result.redirect, {
      headersInit: result.headers,
      status: (result.status ?? 307) as 307,
    });
  }

  if (result.body === undefined) {
    return routeContext.body(null, {
      headersInit: result.headers,
      status: result.status,
    });
  }

  if (typeof result.body === "string") {
    return routeContext.text(result.body, {
      headersInit: result.headers,
      status: result.status,
    });
  }

  return routeContext.json(result.body, {
    headersInit: result.headers,
    status: result.status,
  });
};
