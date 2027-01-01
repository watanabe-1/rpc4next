import { cookies as getCookies, headers as getHeaders } from "next/headers";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { NextRequest } from "next/server";

import { searchParamsToObject } from "../lib/search-params";
import {
  applyMiddlewareResult,
  assertInputSchemas,
  type ExecutionMiddleware,
  getOutputSchema,
  type HandledProcedureCarrier as HandledNextPageProcedureCarrier,
  type InferProcedureDefinition,
  type InferProcedureHandlerContext,
  type InferProcedureHandlerResult,
  type ProcedureCarrier,
  type ProcedureHasInputSchema,
  type ProcedureIsRouteBound,
} from "./next-procedure";
import { getRpcPageTestRequest } from "./page-test-request-context";
import type { ProcedureResult } from "./procedure";
import { attachProcedureDefinition } from "./procedure-definition";
import { getProcedureSteps } from "./procedure-internals";
import type {
  MergeProcedureDefinition,
  ProcedureDefinition,
  ProcedureInputTarget,
  ProcedureRouteBinding,
  WithProcedureDefinition,
} from "./procedure-types";
import { cookiesToObject, entriesToNullPrototypeObject } from "./request-values";
import { createResponseHelpers } from "./route-context";
import type { ValidationSchema } from "./route-types";
import {
  getStandardSchemaMessage,
  parseOutputWithSchema,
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

export type NextPageProcedureCarrier = ProcedureCarrier;

type ProcedureHasHandler<TProcedure extends NextPageProcedureCarrier> = TProcedure extends {
  handler: (...args: never[]) => unknown;
}
  ? true
  : false;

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
    : ProcedureHasInputSchema<TProcedure, TTarget>;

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

const readHeaders = async () => {
  const headers = getRpcPageTestRequest()?.headers ?? (await getHeaders());

  return entriesToNullPrototypeObject(headers.entries());
};

const readCookies = async () => {
  const cookies = getRpcPageTestRequest()?.cookies ?? (await getCookies());

  return cookiesToObject(cookies.getAll());
};

const validatePageInput = async (
  target: ProcedurePageInputTarget,
  input: ProcedureDefinition["input"],
  params: Params,
  searchParams: Query,
  onValidationError: ProcedurePageOnValidationError | undefined,
) => {
  const schema = input?.contracts?.[target];
  let rawValue: unknown;
  switch (target) {
    case "params":
      rawValue = params;
      break;
    case "query":
      rawValue = searchParams;
      break;
    case "headers":
      if (schema) rawValue = await readHeaders();
      break;
    case "cookies":
      if (schema) rawValue = await readCookies();
      break;
  }
  if (!schema) return { ok: true as const, value: rawValue };

  const result = await schema["~standard"].validate(rawValue);

  if (!result.issues) {
    return {
      ok: true as const,
      value: result.value,
    };
  }

  const handled = await (input?.pageOptions?.[target]?.onValidationError ?? onValidationError)?.({
    target,
    value: rawValue,
    issues: result.issues,
    params,
    searchParams,
  });

  if (handled !== undefined) {
    return {
      ok: false as const,
      result: handled,
    };
  }

  throw new Error(getStandardSchemaMessage(result.issues));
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

  if (result.redirect !== undefined) {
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

  if (procedure.definition.output !== undefined && typeof handler !== "function") {
    throw new Error("Page procedures with output schemas must call .handle() before .page().");
  }

  const outputSchema = getOutputSchema(procedure.definition.output);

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
  assertInputSchemas(inputContracts);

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
          if (step.target === "json" || step.target === "formData") continue;
          const inputResult = await validatePageInput(
            step.target,
            procedure.definition.input,
            params,
            searchParams,
            onValidationError,
          );
          if (!inputResult.ok) {
            return inputResult.result as
              | InferPageInputValidationErrorResult<InferProcedureDefinition<TProcedure>>
              | (TOnValidationError extends ProcedurePageOnValidationError
                  ? Awaited<ReturnType<TOnValidationError>>
                  : never);
          }
          executionContext[step.target] = inputResult.value;
        } else {
          if (terminal !== undefined) continue;
          const middleware = procedure.middlewares[step.middleware] as unknown as
            | ExecutionMiddleware<typeof executionContext>
            | undefined;
          terminal = applyMiddlewareResult(executionContext, await middleware?.(executionContext));
          // These results cannot be rendered and should fail before further validation.
          if (terminal instanceof Response || terminal?.redirect !== undefined) break;
        }
      }
      const result =
        terminal ??
        (handler
          ? await handler(executionContext as InferProcedureHandlerContext<TProcedure>)
          : undefined);

      const { data } = assertPageTerminalResult(result);
      const renderedData =
        outputSchema !== undefined ? await parseOutputWithSchema(outputSchema, data) : data;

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
