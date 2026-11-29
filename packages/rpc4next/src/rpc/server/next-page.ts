import { cookies as getCookies, headers as getHeaders } from "next/headers";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { NextRequest } from "next/server";

import { searchParamsToObject } from "../lib/search-params";
import type { RpcErrorCatalog } from "./error";
import { getRpcPageTestRequest } from "./page-test-request-context";
import type { ProcedureMiddleware, ProcedureMiddlewareResult, ProcedureResult } from "./procedure";
import { attachProcedureDefinition } from "./procedure-definition";
import { getProcedureSteps, isProcedureResult } from "./procedure-internals";
import type {
  MergeProcedureDefinition,
  ProcedureDefinition,
  ProcedureInputContract,
  ProcedureRouteBinding,
  WithProcedureDefinition,
} from "./procedure-types";
import type { ProcedureInputTarget } from "./procedure-types";
import { createResponseHelpers } from "./route-context";
import type { ValidationSchema } from "./route-types";
import {
  isStandardSchemaV1,
  type StandardSchemaV1,
  type StandardSchemaV1Issue,
} from "./standard-schema";
import type { Params, Query } from "./types";

type PageSearchParams = Record<string, string | string[] | undefined>;

/** Props shape passed by Next.js App Router page entries. */
export type NextPageProps<TParams extends Params = Params> = {
  params: Promise<TParams>;
  searchParams?: Promise<PageSearchParams>;
};

type NextPageValidatedRenderContext<TValidationSchema extends ValidationSchema> =
  ("params" extends keyof TValidationSchema["output"]
    ? {
        params: TValidationSchema["output"]["params"];
      }
    : Record<never, never>) &
    ("query" extends keyof TValidationSchema["output"]
      ? {
          query: TValidationSchema["output"]["query"];
        }
      : Record<never, never>);

type NextPageDataRenderContext<TProcedure extends NextPageProcedureCarrier, TData> =
  ProcedureHasHandler<TProcedure> extends true
    ? {
        data: TData;
      }
    : Record<never, never>;

type PageResultBody<TResult> = unknown extends TResult
  ? unknown
  : TResult extends unknown
    ? "body" extends keyof TResult
      ? TResult["body"]
      : undefined
    : never;

// Match isProcedureResult: an empty middleware object continues the pipeline.
type PageTerminalResult<TResult> = unknown extends TResult
  ? unknown
  : TResult extends unknown
    ? [Extract<keyof ProcedureResult, keyof TResult>] extends [never]
      ? never
      : TResult
    : never;

type PageTerminalStates<TProcedure extends NextPageProcedureCarrier> =
  InferProcedureDefinition<TProcedure> extends {
    readonly pageTerminalStates: infer TStates;
  }
    ? TStates
    : { result: InferProcedureMiddlewareTerminalResult<TProcedure>; ctx: object };

type PageTerminalRenderContext<
  TProcedure extends NextPageProcedureCarrier,
  TState,
> = TState extends { result: infer TResult; ctx: infer TContext extends object }
  ? [PageTerminalResult<TResult>] extends [never]
    ? never
    : NextPageDataRenderContext<
        TProcedure,
        InferProcedureDefinition<TProcedure> extends { output: { response?: infer TOutput } }
          ? TOutput
          : PageResultBody<PageTerminalResult<TResult>>
      > & { ctx: TContext }
  : never;

/** Context passed to a procedure-backed page render callback. */
export type NextPageRenderContext<
  TProcedure extends NextPageProcedureCarrier = HandledNextPageProcedureCarrier,
  TData = unknown,
  TContext extends object = object,
> = NextPageValidatedRenderContext<InferProcedureValidationSchema<TProcedure>> &
  (
    | (NextPageDataRenderContext<TProcedure, TData> & { ctx: TContext })
    | PageTerminalRenderContext<TProcedure, PageTerminalStates<TProcedure>>
  );

/** Render callback accepted by a procedure `.page(...)` terminal. */
export type NextPageRender<
  TProcedure extends NextPageProcedureCarrier = HandledNextPageProcedureCarrier,
  TData = unknown,
  TContext extends object = object,
  TResult = unknown,
> = (context: NextPageRenderContext<TProcedure, TData, TContext>) => TResult | Promise<TResult>;

/** Handles unexpected exceptions thrown while running a page procedure. */
export type ProcedurePageOnError<TResult = unknown> = (
  error: unknown,
  context: {
    params: Params;
    searchParams: Query;
  },
) => TResult | Promise<TResult>;

/** Default page error handler, which rethrows the original error. */
export const defaultProcedurePageOnError = ((error) => {
  throw error;
}) satisfies ProcedurePageOnError<never>;

export type DefaultProcedurePageOnError = typeof defaultProcedurePageOnError;

export type ProcedurePageInputTarget = Exclude<ProcedureInputTarget, "json" | "formData">;

/** Per-input options for page procedures. `undefined` uses the normal validation error path. */
export type ProcedurePageInputOptions<
  TTarget extends ProcedurePageInputTarget = ProcedurePageInputTarget,
  TValue = unknown,
  TResult = unknown,
> = {
  onValidationError?: (
    context: ProcedurePageOnValidationErrorContext<TTarget, TValue>,
  ) => TResult | Promise<TResult>;
};

/** Context passed to page procedure validation error handlers. */
export type ProcedurePageOnValidationErrorContext<
  TTarget extends ProcedurePageInputTarget = ProcedurePageInputTarget,
  TValue = unknown,
> = {
  target: TTarget;
  value: TValue;
  issues: readonly StandardSchemaV1Issue[];
  params: Params;
  searchParams: Query;
};

/** Handles failed page procedure input validation. */
export type ProcedurePageOnValidationError<TResult = unknown> = (
  context: ProcedurePageOnValidationErrorContext,
) => TResult | Promise<TResult>;

export type NextPageProcedureCarrier = {
  definition: ProcedureDefinition;
  errorCatalog?: RpcErrorCatalog;
  middlewares: readonly ProcedureMiddleware[];
  handler?: (...args: never[]) => unknown;
  middlewareTerminalResult: unknown;
};

type HandledNextPageProcedureCarrier = NextPageProcedureCarrier & {
  handler: (...args: never[]) => unknown;
};

type InferProcedureDefinition<TProcedure extends NextPageProcedureCarrier> = TProcedure extends {
  definition: infer TDefinition extends ProcedureDefinition;
}
  ? TDefinition
  : ProcedureDefinition;

type InferProcedureHandler<TProcedure extends NextPageProcedureCarrier> = TProcedure extends {
  handler: infer THandler;
}
  ? THandler
  : never;

type ProcedureHasHandler<TProcedure extends NextPageProcedureCarrier> = TProcedure extends {
  handler: (...args: never[]) => unknown;
}
  ? true
  : false;

type InferProcedureHandlerContext<TProcedure extends NextPageProcedureCarrier> =
  InferProcedureHandler<TProcedure> extends (context: infer TContext) => unknown ? TContext : never;

type InferProcedureHandlerResult<TProcedure extends NextPageProcedureCarrier> = TProcedure extends {
  handler: (...args: never[]) => infer TResult;
}
  ? Awaited<TResult>
  : never;

type InferProcedureValidationSchema<TProcedure extends NextPageProcedureCarrier> =
  InferProcedureDefinition<TProcedure> extends ProcedureDefinition<
    infer _THttpMethod,
    infer TValidationSchema
  >
    ? TValidationSchema
    : ValidationSchema;

type InferProcedureMiddlewareTerminalResult<TProcedure extends NextPageProcedureCarrier> =
  TProcedure extends {
    middlewareTerminalResult: infer TResult;
  }
    ? Awaited<TResult>
    : never;

type InferProcedureData<TProcedure extends NextPageProcedureCarrier> =
  InferProcedureDefinition<TProcedure> extends { output: { response?: infer TOutput } }
    ? TOutput
    : InferProcedureHandlerResult<TProcedure> extends ProcedureResult<infer TBody>
      ? TBody
      : unknown;

type ProcedureIsRouteBound<TProcedure extends NextPageProcedureCarrier> =
  InferProcedureDefinition<TProcedure> extends {
    route: infer TRoute;
  }
    ? Exclude<TRoute, undefined> extends never
      ? false
      : true
    : false;

type ExtractBoundRouteParams<TProcedure extends NextPageProcedureCarrier> =
  InferProcedureDefinition<TProcedure> extends {
    route: ProcedureRouteBinding<string, infer TParams>;
  }
    ? TParams
    : never;

type ProcedureHasBoundRouteParams<TProcedure extends NextPageProcedureCarrier> = [
  ExtractBoundRouteParams<TProcedure>,
] extends [never]
  ? false
  : keyof ExtractBoundRouteParams<TProcedure> extends never
    ? false
    : true;

type ProcedureHasValidatedParams<TProcedure extends NextPageProcedureCarrier> =
  InferProcedureValidationSchema<TProcedure>["output"] extends {
    params: unknown;
  }
    ? true
    : false;

type ProcedureHasBodyContract<
  TProcedure extends NextPageProcedureCarrier,
  TTarget extends "json" | "formData",
> =
  InferProcedureDefinition<TProcedure> extends { input: { contracts: Record<TTarget, unknown> } }
    ? true
    : InferProcedureDefinition<TProcedure> extends {
          input: ProcedureInputContract<infer TValidationSchema>;
        }
      ? TTarget extends keyof TValidationSchema["input"]
        ? true
        : false
      : false;

type ResponseLike = {
  readonly body: ReadableStream<Uint8Array> | null;
  readonly headers: Headers;
  readonly ok: boolean;
  readonly status: number;
  json: (...args: never[]) => Promise<unknown>;
  text: (...args: never[]) => Promise<string>;
};

type PageIncompatibleTerminalResult<TResult> =
  | Extract<Awaited<TResult>, ResponseLike>
  | Extract<Awaited<TResult>, { redirect: string }>;

type ProcedureHasPageIncompatibleTerminalResult<TProcedure extends NextPageProcedureCarrier> = [
  PageIncompatibleTerminalResult<
    InferProcedureHandlerResult<TProcedure> | InferProcedureMiddlewareTerminalResult<TProcedure>
  >,
] extends [never]
  ? false
  : true;

type NextPageProcedureConstraint<TProcedure extends NextPageProcedureCarrier> =
  InferProcedureDefinition<TProcedure> extends { output: unknown }
    ? ProcedureHasHandler<TProcedure> extends true
      ? NextPageInputHookConstraint<TProcedure>
      : { __error__: "Page procedures with output schemas must call .handle() before .page()." }
    : NextPageInputHookConstraint<TProcedure>;

type NextPageInputHookConstraint<TProcedure extends NextPageProcedureCarrier> =
  InferProcedureDefinition<TProcedure> extends {
    input: { routeValidationErrorTargets: infer TTargets };
  }
    ? [TTargets] extends [never]
      ? NextPageRouteConstraint<TProcedure>
      : {
          __error__: "Route input validation hooks cannot be used by page procedures. Use createPageProcedure().";
        }
    : NextPageRouteConstraint<TProcedure>;

type NextPageRouteConstraint<TProcedure extends NextPageProcedureCarrier> =
  ProcedureIsRouteBound<TProcedure> extends false
    ? {
        __error__: "page() only accepts procedures that were bound with forRoute(routeContract).";
      }
    : ProcedureHasBoundRouteParams<TProcedure> extends true
      ? ProcedureHasValidatedParams<TProcedure> extends true
        ? ProcedureNextPageInputConstraint<TProcedure>
        : {
            __error__: "Bound page procedures with generated params must call .params(schema) before .page().";
          }
      : ProcedureNextPageInputConstraint<TProcedure>;

type ProcedureNextPageInputConstraint<TProcedure extends NextPageProcedureCarrier> =
  ProcedureHasBodyContract<TProcedure, "json"> extends true
    ? {
        __error__: "JSON input contracts are not supported for page procedures.";
      }
    : ProcedureHasBodyContract<TProcedure, "formData"> extends true
      ? {
          __error__: "FormData input contracts are not supported for page procedures.";
        }
      : ProcedureHasPageIncompatibleTerminalResult<TProcedure> extends true
        ? {
            __error__: "Page procedures cannot return Response values or ProcedureResult redirects. Return a ProcedureResult body, or throw redirect()/notFound().";
          }
        : unknown;

export type InferPageInputValidationErrorResult<TDefinition> = TDefinition extends {
  input: { pageValidationErrorResults: infer TResults };
}
  ? Exclude<Awaited<TResults[keyof TResults]>, undefined>
  : never;

/** Next.js page default export produced by a procedure `.page(...)` terminal. */
export type NextPageHandler<
  TProcedure extends NextPageProcedureCarrier = NextPageProcedureCarrier,
  TResult = unknown,
> = WithProcedureDefinition<
  (
    props: NextPageProps,
  ) => Promise<TResult | InferPageInputValidationErrorResult<InferProcedureDefinition<TProcedure>>>,
  MergeProcedureDefinition<InferProcedureDefinition<TProcedure>, { method: never }>
>;

/** Runtime options for adapting a procedure to a Next.js page. */
export type NextPageOptions<
  TOnError extends ProcedurePageOnError = ProcedurePageOnError,
  TOnValidationError extends ProcedurePageOnValidationError | undefined = undefined,
> = {
  onError?: TOnError;
  onValidationError?: TOnValidationError;
};

export type NextPageProcedureOptions<
  TProcedure extends NextPageProcedureCarrier,
  TOnError extends ProcedurePageOnError = ProcedurePageOnError,
  TOnValidationError extends ProcedurePageOnValidationError | undefined = undefined,
> = NextPageOptions<TOnError, TOnValidationError> & NextPageProcedureConstraint<TProcedure>;

type NextPageArgs<
  TProcedure extends NextPageProcedureCarrier,
  TResult,
  TOnError extends ProcedurePageOnError,
  TOnValidationError extends ProcedurePageOnValidationError | undefined,
> =
  NextPageProcedureConstraint<TProcedure> extends infer TConstraint
    ? TConstraint extends { __error__: string }
      ? [render: TConstraint, options?: never]
      : [
          render: NextPageRender<TProcedure, InferProcedureData<TProcedure>, object, TResult>,
          options?: NextPageProcedureOptions<TProcedure, TOnError, TOnValidationError>,
        ]
    : never;

const getStandardSchemaMessage = (issues: readonly StandardSchemaV1Issue[]) => {
  return issues[0]?.message ?? "Validation failed.";
};

const parseOutputWithSchema = async (schema: StandardSchemaV1, value: unknown) => {
  const result = await schema["~standard"].validate(value);

  if (result.issues) {
    throw new Error("Procedure output validation failed.");
  }

  return result.value;
};

const normalizeSearchParams = (searchParams: PageSearchParams | undefined): Query => {
  const urlSearchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams ?? {})) {
    if (value === undefined) {
      continue;
    }

    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      urlSearchParams.append(key, item);
    }
  }

  return searchParamsToObject(urlSearchParams);
};

const encodePathValue = (value: string | string[] | undefined) => {
  if (value === undefined) {
    return "";
  }

  const values = Array.isArray(value) ? value : [value];

  return values.map((item) => encodeURIComponent(item)).join("/");
};

const createPageRequest = (
  pathname: string | undefined,
  params: Params,
  searchParams: Query,
): NextRequest => {
  const path = (pathname ?? "/")
    .split("/")
    .map((segment) => {
      const match = /^\[\[\.\.\.([^\]]+)\]\]$|^\[\.\.\.([^\]]+)\]$|^\[([^\]]+)\]$/.exec(segment);
      if (match) {
        return encodePathValue(params[match[1] ?? match[2] ?? match[3] ?? ""]);
      }

      // Contracts contain encoded static segments. Decode exactly once before
      // encoding, also accepting raw static text in manually supplied contracts.
      let value = segment;
      try {
        value = decodeURIComponent(segment);
      } catch {
        // A malformed escape is literal segment data.
      }

      return encodeURIComponent(value);
    })
    .join("/");
  const url = new URL("http://localhost");
  url.pathname = path;

  for (const [key, value] of Object.entries(searchParams)) {
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      url.searchParams.append(key, item);
    }
  }

  return new NextRequest(url);
};

const createPageHelpers = () => ({
  redirect,
  notFound,
});

const entriesToNullPrototypeObject = <TValue>(
  entries: Iterable<readonly [string, TValue]>,
): Record<string, TValue> => {
  const result: Record<string, TValue> = Object.create(null);

  for (const [key, value] of entries) {
    result[key] = value;
  }

  return result;
};

const readHeaders = async () => {
  const request = getRpcPageTestRequest();
  if (request) {
    return entriesToNullPrototypeObject(request.headers.entries());
  }

  return entriesToNullPrototypeObject((await getHeaders()).entries());
};

const readCookies = async () => {
  const request = getRpcPageTestRequest();
  if (request) {
    return entriesToNullPrototypeObject(
      request.cookies.getAll().map((cookie) => [cookie.name, cookie.value] as const),
    );
  }

  const cookieStore = await getCookies();

  return entriesToNullPrototypeObject(
    cookieStore.getAll().map((cookie) => [cookie.name, cookie.value] as const),
  );
};

const parseContract = async <TTarget extends ProcedurePageInputTarget>(
  target: TTarget,
  schema: StandardSchemaV1 | undefined,
  rawValue: unknown,
  context: {
    onValidationError: ProcedurePageOnValidationError | undefined;
    inputOptions: Partial<Record<ProcedurePageInputTarget, ProcedurePageInputOptions>>;
    params: Params;
    searchParams: Query;
  },
) => {
  if (!schema) {
    return {
      ok: true as const,
      value: rawValue,
    };
  }

  const result = await schema["~standard"].validate(rawValue);

  if (!result.issues) {
    return {
      ok: true as const,
      value: result.value,
    };
  }

  const handled = await (
    context.inputOptions[target]?.onValidationError ?? context.onValidationError
  )?.({
    target,
    value: rawValue,
    issues: result.issues,
    params: context.params,
    searchParams: context.searchParams,
  });

  if (handled !== undefined) {
    return {
      ok: false as const,
      result: handled,
    };
  }

  throw new Error(getStandardSchemaMessage(result.issues));
};

const validateProcedureInputs = async (
  params: Params,
  query: Query,
  procedureDefinition: ProcedureDefinition,
  onValidationError: ProcedurePageOnValidationError | undefined,
) => {
  const contracts = procedureDefinition.input?.contracts ?? {};

  const headers = contracts.headers ? await readHeaders() : undefined;
  const cookies = contracts.cookies ? await readCookies() : undefined;

  const validationContext = {
    onValidationError,
    inputOptions: procedureDefinition.input?.pageOptions ?? {},
    params,
    searchParams: query,
  };

  const paramsResult = await parseContract("params", contracts.params, params, validationContext);
  if (!paramsResult.ok) return paramsResult;

  const queryResult = await parseContract("query", contracts.query, query, validationContext);
  if (!queryResult.ok) return queryResult;

  const headersResult = await parseContract(
    "headers",
    contracts.headers,
    headers,
    validationContext,
  );
  if (!headersResult.ok) return headersResult;

  const cookiesResult = await parseContract(
    "cookies",
    contracts.cookies,
    cookies,
    validationContext,
  );
  if (!cookiesResult.ok) return cookiesResult;

  return {
    ok: true as const,
    params: paramsResult.value,
    query: queryResult.value,
    headers: headersResult.value,
    cookies: cookiesResult.value,
  };
};

const assertPageTerminalResult = (result: Response | ProcedureResult | undefined) => {
  if (result === undefined) {
    return {
      data: undefined,
    };
  }

  if (result instanceof Response) {
    throw new Error(
      "Page procedures cannot render Response values. Throw redirect()/notFound() or return a ProcedureResult body instead.",
    );
  }

  if (result.redirect) {
    throw new Error(
      "Page procedures cannot render ProcedureResult redirects. Use next/navigation redirect() instead.",
    );
  }

  return {
    data: result.body,
  };
};

/** Adapts a route-bound procedure into a Next.js App Router page handler. */
export const createNextPage = <
  TProcedure extends NextPageProcedureCarrier,
  TResult = unknown,
  TOnError extends ProcedurePageOnError = DefaultProcedurePageOnError,
  TOnValidationError extends ProcedurePageOnValidationError | undefined = undefined,
>(
  procedure: TProcedure,
  ...[render, options]: NextPageArgs<TProcedure, TResult, TOnError, TOnValidationError>
): NextPageHandler<
  TProcedure,
  | TResult
  | Awaited<ReturnType<TOnError>>
  | (TOnValidationError extends ProcedurePageOnValidationError
      ? Awaited<ReturnType<TOnValidationError>>
      : never)
> => {
  const handler = procedure.handler as
    | ((
        context: InferProcedureHandlerContext<TProcedure>,
      ) => Response | ProcedureResult | Promise<Response | ProcedureResult>)
    | undefined;
  const onError = options?.onError ?? defaultProcedurePageOnError;
  const onValidationError = options?.onValidationError;
  const outputSchema = procedure.definition.output?.schema;

  if (procedure.definition.output !== undefined && typeof handler !== "function") {
    throw new Error("Page procedures with output schemas must call .handle() before .page().");
  }

  if (procedure.definition.output !== undefined && !isStandardSchemaV1(outputSchema)) {
    throw new Error("Procedure output contracts must implement Standard Schema V1 when declared.");
  }

  if (
    Object.values(procedure.definition.input?.options ?? {}).some(
      (option) => option?.onValidationError,
    )
  ) {
    throw new Error(
      "Route input validation hooks cannot be used by page procedures. Use createPageProcedure().",
    );
  }

  const inputContracts = procedure.definition.input?.contracts ?? {};
  if (Object.values(inputContracts).some((schema) => !isStandardSchemaV1(schema))) {
    throw new Error("Procedure input contracts must implement Standard Schema V1.");
  }

  const pageHandler = async (
    props: NextPageProps,
  ): Promise<
    | TResult
    | InferPageInputValidationErrorResult<InferProcedureDefinition<TProcedure>>
    | Awaited<ReturnType<TOnError>>
    | (TOnValidationError extends ProcedurePageOnValidationError
        ? Awaited<ReturnType<TOnValidationError>>
        : never)
  > => {
    const params = await props.params;
    const searchParams = normalizeSearchParams(await props.searchParams);

    try {
      if (inputContracts.json || inputContracts.formData) {
        throw new Error("Page procedures do not support json or formData input contracts.");
      }

      const request = createPageRequest(procedure.definition.route?.pathname, params, searchParams);
      const executionContext = {
        request,
        params: undefined as unknown,
        query: undefined as unknown,
        headers: undefined as unknown,
        cookies: undefined as unknown,
        json: undefined,
        formData: undefined,
        response: createResponseHelpers(procedure.errorCatalog),
        page: createPageHelpers(),
        ctx: {} as Record<string, unknown>,
      };

      let terminal: Response | ProcedureResult | undefined;
      for (const step of getProcedureSteps(procedure.definition, procedure.middlewares.length)) {
        if ("target" in step) {
          // A terminal page result still renders with validated params and query.
          if (terminal !== undefined && step.target !== "params" && step.target !== "query") {
            continue;
          }
          const input = procedure.definition.input;
          const inputResult = await validateProcedureInputs(
            params,
            searchParams,
            {
              ...procedure.definition,
              input: { ...input, contracts: { [step.target]: input?.contracts?.[step.target] } },
            },
            onValidationError,
          );
          if (!inputResult.ok) {
            return inputResult.result as
              | InferPageInputValidationErrorResult<InferProcedureDefinition<TProcedure>>
              | (TOnValidationError extends ProcedurePageOnValidationError
                  ? Awaited<ReturnType<TOnValidationError>>
                  : never);
          }
          if (
            step.target === "params" ||
            step.target === "query" ||
            step.target === "headers" ||
            step.target === "cookies"
          ) {
            Object.assign(executionContext, { [step.target]: inputResult[step.target] });
          }
        } else {
          if (terminal !== undefined) continue;
          const middleware = procedure.middlewares[step.middleware] as unknown as
            | ((
                context: typeof executionContext,
              ) => ProcedureMiddlewareResult | Promise<ProcedureMiddlewareResult>)
            | undefined;
          const value = await middleware?.(executionContext);
          if (value instanceof Response || isProcedureResult(value)) {
            terminal = value;
            // These results cannot be rendered and should fail before further validation.
            if (value instanceof Response || value.redirect) break;
            continue;
          }
          if (value && typeof value === "object" && "ctx" in value) {
            executionContext.ctx = {
              ...executionContext.ctx,
              ...(value.ctx as Record<string, unknown>),
            };
          }
        }
      }
      const result =
        terminal ??
        (handler
          ? await handler(executionContext as InferProcedureHandlerContext<TProcedure>)
          : undefined);

      const { data } = assertPageTerminalResult(result);
      const renderedData =
        outputSchema !== undefined
          ? await parseOutputWithSchema(outputSchema as StandardSchemaV1, data)
          : data;

      return await render({
        ...(handler ? { data: renderedData as InferProcedureData<TProcedure> } : {}),
        params: executionContext.params,
        query: executionContext.query,
        ctx: executionContext.ctx,
      } as NextPageRenderContext<TProcedure, InferProcedureData<TProcedure>>);
    } catch (error) {
      unstable_rethrow(error);

      return onError(error, {
        params,
        searchParams,
      }) as Awaited<ReturnType<TOnError>>;
    }
  };

  return attachProcedureDefinition(pageHandler, procedure.definition) as NextPageHandler<
    TProcedure,
    | TResult
    | InferPageInputValidationErrorResult<InferProcedureDefinition<TProcedure>>
    | Awaited<ReturnType<TOnError>>
    | (TOnValidationError extends ProcedurePageOnValidationError
        ? Awaited<ReturnType<TOnValidationError>>
        : never)
  >;
};
