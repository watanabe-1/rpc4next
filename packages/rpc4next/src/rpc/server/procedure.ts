import type { NextRequest, NextResponse } from "next/server";
import type { HttpMethod } from "rpc4next-shared";

import type { HttpStatusCode, SuccessfulHttpStatusCode } from "../lib/http-status-code-types";
import { defaultRpcErrorCatalog, defineRpcErrors } from "./error";
import type { DefaultRpcErrorCatalog, DefineRpcErrors, RpcErrorCatalog } from "./error";
import type { RpcMeta } from "./meta";
import {
  createNextPage as adaptProcedureToNextPage,
  type NextPageHandler,
  type ProcedurePageInputOptions,
  type ProcedurePageInputTarget,
  type ProcedurePageOnError,
  type ProcedurePageOnValidationError,
} from "./next-page";
import { createNextRoute as adaptProcedureToNextRoute, type NextRouteExports } from "./next-route";
import type { ProcedureOnError, ProcedureOnErrorResult } from "./on-error";
import type {
  AnyProcedureOnError,
  AnyProcedureValidationErrorHandler,
  ExtractProcedureSharedPageOnError,
  ExtractProcedureSharedPageOnValidationError,
  ExtractProcedureSharedRouteOnError,
  ExtractProcedureSharedRouteOnValidationError,
  ProcedureDefaults,
  ProcedureNextPageArgs,
  ProcedureNextRouteTerminalArgs,
  ProcedureNextRouteTerminalOptions,
  ProcedureSharedPageDefaults,
  ProcedureSharedRouteDefaults,
  ProcedureSharedDefaults,
} from "./procedure-adapter-types";
import type { MergeProcedureMiddlewareContext } from "./procedure-context-types";
import {
  withProcedureInputContract,
  withProcedureMeta,
  withProcedureOutput,
  withProcedureRouteBinding,
  withProcedureStep,
} from "./procedure-internals";
import {
  type EmptyProcedureDefinition,
  type MergeProcedureDefinition,
  type ProcedureDefinition,
  type ProcedureInputContract,
  type ProcedureInputOptions,
  type ProcedureInputTarget,
  type ProcedureOutputContract,
  type ProcedureRouteBinding,
  type ProcedureRouteContract,
  type ProcedureValidationErrorHandlerResult,
  type ProcedureValidationErrorHandler,
  type ProcedureValidationErrorResponseMap,
} from "./procedure-types";
import type { ValidationSchema } from "./route-types";
import type { InferSchemaInput, InferSchemaOutput } from "./schema-inference";
import type { StandardSchemaV1 } from "./standard-schema";
import type { Params, Query, ResponseHelpers } from "./types";

/** Procedure adapter surface currently available to a builder. */
export type ProcedureAdapterMode = "neutral" | "route" | "page";

/** Navigation helpers available inside page procedure handlers and middleware. */
export type ProcedurePageHelpers = {
  redirect: (url: string, type?: "replace" | "push") => never;
  notFound: () => never;
};

type ExtractValidationSchema<TDefinition extends ProcedureDefinition> =
  TDefinition extends ProcedureDefinition<infer _THttpMethod, infer TValidationSchema>
    ? TValidationSchema
    : ValidationSchema;

type ExtractProcedureOutput<TDefinition extends ProcedureDefinition> = TDefinition extends {
  output: { input?: infer TInput };
}
  ? TInput
  : TDefinition extends ProcedureDefinition<
        infer _THttpMethod,
        infer _TValidationSchema,
        infer TOutput
      >
    ? TOutput
    : unknown;

type ExtractProcedureRouteBinding<TDefinition extends ProcedureDefinition> =
  TDefinition extends ProcedureDefinition<
    infer _THttpMethod,
    infer _TValidationSchema,
    infer _TRouteResponse,
    infer _TMeta,
    infer TRoute
  >
    ? TRoute
    : undefined;

export type { ProcedureContextAddition, ProcedureContextUpdate } from "./procedure-context-types";

type ExtractProcedureMiddlewareTerminalResult<TMiddleware> = TMiddleware extends (
  ...args: never[]
) => infer TResult
  ? Extract<Awaited<TResult>, Response | NextResponse | ProcedureResult>
  : never;

type MergeProcedureDefinitionWithMiddleware<
  TDefinition extends ProcedureDefinition,
  TMiddleware,
  TContext extends object,
> = [ExtractProcedureMiddlewareTerminalResult<TMiddleware>] extends [never]
  ? TDefinition
  : Omit<TDefinition, "pageTerminalStates"> & {
      readonly pageTerminalStates:
        | (TDefinition extends { readonly pageTerminalStates: infer TStates } ? TStates : never)
        | { result: ExtractProcedureMiddlewareTerminalResult<TMiddleware>; ctx: TContext };
    };

type ExtractBoundRouteParams<TDefinition extends ProcedureDefinition> =
  ExtractProcedureRouteBinding<TDefinition> extends ProcedureRouteBinding<string, infer TParams>
    ? TParams
    : never;

type HasBoundRouteParams<TDefinition extends ProcedureDefinition> = [
  ExtractBoundRouteParams<TDefinition>,
] extends [never]
  ? false
  : keyof ExtractBoundRouteParams<TDefinition> extends never
    ? false
    : true;

type HasValidatedParams<TDefinition extends ProcedureDefinition> =
  ExtractValidationSchema<TDefinition>["output"] extends {
    params: unknown;
  }
    ? true
    : false;

type InferProcedureParams<TDefinition extends ProcedureDefinition> =
  "params" extends keyof ExtractValidationSchema<TDefinition>["output"]
    ? ProcedureValueFor<
        ExtractValidationSchema<TDefinition>,
        "params",
        ExtractBoundRouteParams<TDefinition>
      >
    : [ExtractBoundRouteParams<TDefinition>] extends [never]
      ? Params
      : ExtractBoundRouteParams<TDefinition>;

type ProcedureValueFor<
  TValidationSchema extends ValidationSchema,
  TTarget extends ProcedureInputTarget,
  TFallback,
> = TTarget extends keyof TValidationSchema["output"]
  ? TValidationSchema["output"][TTarget]
  : TFallback;

type ExtendValidationSchema<
  TValidationSchema extends ValidationSchema,
  TTarget extends ProcedureInputTarget,
  TSchema,
> = {
  input: TValidationSchema["input"] & Record<TTarget, InferSchemaInput<TSchema>>;
  output: TValidationSchema["output"] & Record<TTarget, InferSchemaOutput<TSchema>>;
};

// Distinguish an absent hook from a hook that always throws (return type never).
declare const noValidationErrorHook: unique symbol;
type NoValidationErrorHook = typeof noValidationErrorHook;

type ExtendProcedureInputDefinition<
  TDefinition extends ProcedureDefinition,
  TTarget extends ProcedureInputTarget,
  TSchema extends StandardSchemaV1,
  TOnValidationErrorResult = NoValidationErrorHook,
  TDefaults = undefined,
> = MergeProcedureDefinition<
  TDefinition,
  {
    input: ProcedureInputContract<
      ExtendValidationSchema<ExtractValidationSchema<TDefinition>, TTarget, TSchema>,
      ExtractProcedureValidationErrorResponses<TDefinition> &
        Record<TTarget, InferProcedureValidationErrorRouteResponse<TOnValidationErrorResult>>
    > & {
      contracts: NonNullable<TDefinition["input"]>["contracts"] & Record<TTarget, TSchema>;
      pageValidationErrorResults: ExtractPageValidationErrorResults<TDefinition> &
        Record<
          TTarget,
          ExtractProcedureAdapterMode<TDefaults> extends "page"
            ? Exclude<TOnValidationErrorResult, NoValidationErrorHook>
            : never
        >;
      routeValidationErrorTargets:
        | ExtractRouteValidationErrorTargets<TDefinition>
        | (ExtractProcedureAdapterMode<TDefaults> extends "page"
            ? never
            : [NoValidationErrorHook] extends [TOnValidationErrorResult]
              ? never
              : TTarget);
    };
  }
>;

type ExtractPageValidationErrorResults<TDefinition> = TDefinition extends {
  input: { pageValidationErrorResults: infer TResults };
}
  ? TResults
  : Record<never, never>;
type ExtractRouteValidationErrorTargets<TDefinition> = TDefinition extends {
  input: { routeValidationErrorTargets: infer TTargets };
}
  ? TTargets
  : never;

type BuilderInputValidationErrorResult<TDefaults> =
  ExtractProcedureAdapterMode<TDefaults> extends "page"
    ? unknown
    : ProcedureValidationErrorHandlerResult | NoValidationErrorHook;

type BuilderInputOptions<
  TDefaults,
  TTarget extends ProcedureInputTarget,
  TValue,
  TResult,
  TErrorCatalog extends RpcErrorCatalog,
> =
  ExtractProcedureAdapterMode<TDefaults> extends "page"
    ? ProcedurePageInputOptions<Extract<TTarget, ProcedurePageInputTarget>, TValue, TResult>
    : ProcedureInputOptions<
        TTarget,
        TValue,
        Extract<TResult, ProcedureValidationErrorHandlerResult>,
        TErrorCatalog
      >;

// Builder mode determines the callback API; retain that distinction when storing hooks.
const isPageInputOptions = <
  TTarget extends ProcedureInputTarget,
  TValue,
  TResult,
  TErrorCatalog extends RpcErrorCatalog,
>(
  defaults: unknown,
  options:
    | ProcedureInputOptions<
        TTarget,
        TValue,
        Extract<TResult, ProcedureValidationErrorHandlerResult>,
        TErrorCatalog
      >
    | ProcedurePageInputOptions<Extract<TTarget, ProcedurePageInputTarget>, TValue, TResult>
    | undefined,
): options is ProcedurePageInputOptions<
  Extract<TTarget, ProcedurePageInputTarget>,
  TValue,
  TResult
> =>
  options !== undefined &&
  typeof defaults === "object" &&
  defaults !== null &&
  "page" in defaults &&
  defaults.page !== undefined;

type ExtractProcedureValidationErrorResponses<TDefinition extends ProcedureDefinition> =
  TDefinition extends {
    input: ProcedureInputContract<ValidationSchema, infer TValidationErrorResponses>;
  }
    ? TValidationErrorResponses
    : Record<never, never>;

type InferProcedureValidationErrorRouteResponse<TOnValidationErrorResult> = Exclude<
  Extract<
    Awaited<TOnValidationErrorResult>,
    ProcedureValidationErrorResponseMap[ProcedureInputTarget]
  >,
  undefined
>;

type HasProcedureInputContractTarget<
  TDefinition extends ProcedureDefinition,
  TTarget extends ProcedureInputTarget,
> = TDefinition extends {
  input: ProcedureInputContract<infer TValidationSchema>;
}
  ? TTarget extends keyof TValidationSchema["input"]
    ? true
    : false
  : false;

type BodyContractConflictError<
  TUsed extends "json" | "formData",
  TNext extends "json" | "formData",
> = {
  __error__: "Procedure body contracts are mutually exclusive; use either .json(schema) or .formData(schema), not both.";
  __existingBodyContract__: TUsed;
  __nextBodyContract__: TNext;
};

type BodyContractSchemaArg<
  TDefinition extends ProcedureDefinition,
  TTarget extends "json" | "formData",
  TSchema extends StandardSchemaV1,
> = TTarget extends "json"
  ? HasProcedureInputContractTarget<TDefinition, "formData"> extends true
    ? TSchema & BodyContractConflictError<"formData", "json">
    : TSchema
  : HasProcedureInputContractTarget<TDefinition, "json"> extends true
    ? TSchema & BodyContractConflictError<"json", "formData">
    : TSchema;

type InvalidBoundRouteParamsSchema<TExpected, TActual> = {
  __error__: "Procedure params schema output must cover the generated route params contract.";
  __expectedParams__: TExpected;
  __actualParams__: TActual;
};

type RouteParamsCompatibility<TExpected, TActual> = keyof TExpected extends never
  ? unknown
  : [TActual] extends [TExpected]
    ? unknown
    : InvalidBoundRouteParamsSchema<TExpected, TActual>;

type BoundRouteContractArg<
  TDefinition extends ProcedureDefinition,
  TRouteContract extends ProcedureRouteContract,
> = TRouteContract &
  (HasValidatedParams<TDefinition> extends true
    ? RouteParamsCompatibility<
        TRouteContract["params"],
        ProcedureValueFor<ExtractValidationSchema<TDefinition>, "params", never>
      >
    : unknown);

type BoundRouteParamsSchemaArg<
  TDefinition extends ProcedureDefinition,
  TSchema extends StandardSchemaV1,
> = TSchema &
  (HasBoundRouteParams<TDefinition> extends true
    ? RouteParamsCompatibility<ExtractBoundRouteParams<TDefinition>, InferSchemaOutput<TSchema>>
    : unknown);

type MissingBoundRouteParamsError = {
  __error__: "Bound procedures with generated params must call .params(schema) before .handle().";
};

type ProcedureHandleArgs<
  TDefinition extends ProcedureDefinition,
  TContext extends object,
  TMode extends ProcedureAdapterMode,
  TErrorCatalog extends RpcErrorCatalog,
  THandler extends ProcedureHandler<
    ExtractValidationSchema<TDefinition>,
    InferProcedureParams<TDefinition>,
    TContext,
    ExtractProcedureOutput<TDefinition>,
    TErrorCatalog,
    TMode
  >,
> =
  HasBoundRouteParams<TDefinition> extends true
    ? HasValidatedParams<TDefinition> extends true
      ? [handler: THandler]
      : [handler: THandler & MissingBoundRouteParamsError]
    : [handler: THandler];

/**
 * Portable return shape for procedure handlers.
 *
 * Route procedures convert it to a typed HTTP response. Page procedures pass `body` to the page
 * render callback as `data`. An empty handler result produces an empty route response or undefined
 * page data.
 */
export type ProcedureResult<TBody = unknown> = {
  status?: HttpStatusCode;
  headers?: HeadersInit;
  body?: TBody;
  redirect?: string;
};

/** Response helpers available inside route procedure handlers. */
export type ProcedureResponseHelpers<
  TOutput = unknown,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
> = ResponseHelpers<TOutput, TErrorCatalog>;

/** Handler result for page procedures, where HTTP redirects are not allowed. */
export type ProcedurePageResult<TBody = unknown> = Omit<ProcedureResult<TBody>, "redirect"> & {
  redirect?: never;
};

type ProcedureValidatedContext<
  TValidationSchema extends ValidationSchema,
  TBoundParams,
> = ("params" extends keyof TValidationSchema["output"]
  ? {
      params: ProcedureValueFor<TValidationSchema, "params", TBoundParams>;
    }
  : Record<never, never>) &
  ("query" extends keyof TValidationSchema["output"]
    ? {
        query: ProcedureValueFor<TValidationSchema, "query", Query>;
      }
    : Record<never, never>) &
  ("json" extends keyof TValidationSchema["output"]
    ? {
        json: ProcedureValueFor<TValidationSchema, "json", undefined>;
      }
    : Record<never, never>) &
  ("formData" extends keyof TValidationSchema["output"]
    ? {
        formData: ProcedureValueFor<TValidationSchema, "formData", undefined>;
      }
    : Record<never, never>) &
  ("headers" extends keyof TValidationSchema["output"]
    ? {
        headers: ProcedureValueFor<TValidationSchema, "headers", undefined>;
      }
    : Record<never, never>) &
  ("cookies" extends keyof TValidationSchema["output"]
    ? {
        cookies: ProcedureValueFor<TValidationSchema, "cookies", undefined>;
      }
    : Record<never, never>);

/** Context passed to a final procedure handler. */
export type ProcedureHandlerContext<
  TValidationSchema extends ValidationSchema = ValidationSchema,
  TBoundParams = Params,
  TContext extends object = Record<never, never>,
  TOutput = unknown,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TMode extends ProcedureAdapterMode = "neutral",
> = ProcedureValidatedContext<TValidationSchema, TBoundParams> & {
  request: NextRequest;
  ctx: TContext;
} & (TMode extends "page"
    ? {
        page: ProcedurePageHelpers;
      }
    : {
        response: ProcedureResponseHelpers<TOutput, TErrorCatalog>;
      });

/** Context passed to procedure middleware. */
export type ProcedureMiddlewareContext<
  TValidationSchema extends ValidationSchema = ValidationSchema,
  TBoundParams = Params,
  TContext extends object = Record<never, never>,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TMode extends ProcedureAdapterMode = "neutral",
> = ProcedureValidatedContext<TValidationSchema, TBoundParams> & {
  request: NextRequest;
  ctx: TContext;
} & (TMode extends "page"
    ? {
        page: ProcedurePageHelpers;
      }
    : {
        response: ResponseHelpers<unknown, TErrorCatalog>;
      });

type ProcedureRouteTerminalResult = Response | NextResponse | ProcedureResult;

type PageIncompatibleTerminalResult<TResult> =
  | Extract<Awaited<TResult>, Response | NextResponse>
  | Extract<Awaited<TResult>, { redirect: string }>;

type HasPageIncompatibleTerminalResult<TResult> = [
  PageIncompatibleTerminalResult<TResult>,
] extends [never]
  ? false
  : true;

type ProcedurePageMiddlewareResult<TContextExtension extends object = Record<never, never>> =
  | undefined
  | { ctx: TContextExtension };

/** Values middleware may return to continue, extend `ctx`, or short-circuit route procedures. */
export type ProcedureMiddlewareResult<
  TContextExtension extends object = Record<never, never>,
  TMode extends ProcedureAdapterMode = "neutral",
> = TMode extends "page"
  ? ProcedurePageMiddlewareResult<TContextExtension>
  : undefined | ProcedureRouteTerminalResult | { ctx: TContextExtension };

/** Values a final procedure handler may return. */
type ValidatedProcedureResult<TOutput, TMode extends ProcedureAdapterMode> = TMode extends "page"
  ? undefined extends TOutput
    ? ProcedurePageResult<TOutput>
    : ProcedurePageResult<TOutput> & { body: TOutput }
  : undefined extends TOutput
    ? ProcedureResult<TOutput>
    : ProcedureResult<TOutput> &
        (
          | { body: TOutput }
          | { redirect: string }
          | { status: Exclude<HttpStatusCode, SuccessfulHttpStatusCode> }
        );

export type ProcedureHandlerResult<
  TOutput = unknown,
  TMode extends ProcedureAdapterMode = "neutral",
> = TMode extends "page"
  ? ValidatedProcedureResult<TOutput, TMode> | Promise<ValidatedProcedureResult<TOutput, TMode>>
  : | Response
    | NextResponse
    | ValidatedProcedureResult<TOutput, TMode>
    | Promise<Response | NextResponse | ValidatedProcedureResult<TOutput, TMode>>;

type ProcedureAnyHandlerResult<TOutput = unknown> =
  | Response
  | NextResponse
  | ProcedureResult<TOutput>
  | Promise<Response | NextResponse | ProcedureResult<TOutput>>;

/** Middleware function for composing reusable validation, auth, logging, and context setup. */
export type ProcedureMiddleware<
  TValidationSchema extends ValidationSchema = ValidationSchema,
  TBoundParams = Params,
  TContext extends object = Record<never, never>,
  TContextExtension extends object = Record<never, never>,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TMode extends ProcedureAdapterMode = "neutral",
> = (
  context: ProcedureMiddlewareContext<
    TValidationSchema,
    TBoundParams,
    TContext,
    TErrorCatalog,
    TMode
  >,
) =>
  | Promise<ProcedureMiddlewareResult<TContextExtension, TMode>>
  | ProcedureMiddlewareResult<TContextExtension, TMode>;

/** Final handler function for a procedure builder chain. */
export type ProcedureHandler<
  TValidationSchema extends ValidationSchema = ValidationSchema,
  TBoundParams = Params,
  TContext extends object = Record<never, never>,
  TOutput = unknown,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TMode extends ProcedureAdapterMode = "neutral",
> = (
  context: ProcedureHandlerContext<
    TValidationSchema,
    TBoundParams,
    TContext,
    TOutput,
    TErrorCatalog,
    TMode
  >,
) => ProcedureHandlerResult<TOutput, TMode>;

type ProcedureBase<
  TDefinition extends ProcedureDefinition = EmptyProcedureDefinition,
  TContext extends object = Record<never, never>,
  TOutput = ExtractProcedureOutput<TDefinition>,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  THandler extends (...args: never[]) => ProcedureAnyHandlerResult<TOutput> = ProcedureHandler<
    ExtractValidationSchema<TDefinition>,
    InferProcedureParams<TDefinition>,
    TContext,
    TOutput,
    TErrorCatalog
  >,
  TMiddlewareTerminalResult = never,
> = {
  readonly definition: TDefinition;
  readonly errorCatalog: TErrorCatalog;
  readonly middlewares: readonly ProcedureMiddleware[];
  readonly handler: THandler;
  readonly middlewareTerminalResult: TMiddlewareTerminalResult;
};

type ProcedureNextRouteMethod<
  TDefinition extends ProcedureDefinition,
  TContext extends object,
  TOutput,
  THandler extends (...args: never[]) => ProcedureAnyHandlerResult<TOutput>,
  TDefaults,
  TErrorCatalog extends RpcErrorCatalog,
  TMiddlewareTerminalResult,
  TMethod extends HttpMethod,
> = {
  <
    TValidateOutput extends boolean = true,
    TOnError extends AnyProcedureOnError = ExtractProcedureSharedRouteOnError<TDefaults>,
    TOnValidationError extends AnyProcedureValidationErrorHandler | undefined =
      | AnyProcedureValidationErrorHandler
      | undefined,
  >(
    options: ProcedureNextRouteTerminalOptions<
      Procedure<
        TDefinition,
        TContext,
        TOutput,
        THandler,
        TDefaults,
        TErrorCatalog,
        TMiddlewareTerminalResult
      >,
      TMethod,
      TValidateOutput,
      TDefaults,
      TOnError,
      TOnValidationError
    > & { onValidationError: TOnValidationError },
  ): NextRouteExports<
    Procedure<
      TDefinition,
      TContext,
      TOutput,
      THandler,
      TDefaults,
      TErrorCatalog,
      TMiddlewareTerminalResult
    >,
    TMethod,
    TValidateOutput,
    TOnError,
    TOnValidationError
  >;
  <
    TValidateOutput extends boolean = true,
    TOnError extends AnyProcedureOnError = ExtractProcedureSharedRouteOnError<TDefaults>,
    TOnValidationError extends AnyProcedureValidationErrorHandler | undefined =
      ExtractProcedureSharedRouteOnValidationError<TDefaults>,
  >(
    ...args: ProcedureNextRouteTerminalArgs<
      Procedure<
        TDefinition,
        TContext,
        TOutput,
        THandler,
        TDefaults,
        TErrorCatalog,
        TMiddlewareTerminalResult
      >,
      TMethod,
      TValidateOutput,
      TDefaults,
      TOnError,
      TOnValidationError
    >
  ): NextRouteExports<
    Procedure<
      TDefinition,
      TContext,
      TOutput,
      THandler,
      TDefaults,
      TErrorCatalog,
      TMiddlewareTerminalResult
    >,
    TMethod,
    TValidateOutput,
    TOnError,
    TOnValidationError
  >;
};

type RouteMethod = Exclude<HttpMethod, "OPTIONS">;

type ProcedureRouteTerminalMethods<
  TDefinition extends ProcedureDefinition,
  TContext extends object,
  TOutput,
  THandler extends (...args: never[]) => ProcedureAnyHandlerResult<TOutput>,
  TDefaults,
  TErrorCatalog extends RpcErrorCatalog,
  TMiddlewareTerminalResult,
> = {
  [TMethod in RouteMethod as Lowercase<TMethod>]: ProcedureNextRouteMethod<
    TDefinition,
    TContext,
    TOutput,
    THandler,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    TMethod
  >;
};

type ExtractProcedureHandlerData<THandler, TFallback> = THandler extends (
  ...args: never[]
) => infer TResult
  ? Awaited<TResult> extends ProcedureResult<infer TBody>
    ? TBody
    : TFallback
  : TFallback;

type ProcedureNextPageMethod<
  TDefinition extends ProcedureDefinition,
  TContext extends object,
  TOutput,
  THandler extends (...args: never[]) => ProcedureAnyHandlerResult<TOutput>,
  TDefaults,
  TErrorCatalog extends RpcErrorCatalog,
  TMiddlewareTerminalResult,
> = <
  TResult = unknown,
  TOnError extends ProcedurePageOnError = ExtractProcedureSharedPageOnError<TDefaults>,
  TOnValidationError extends ProcedurePageOnValidationError | undefined =
    ExtractProcedureSharedPageOnValidationError<TDefaults>,
>(
  ...args: ProcedureNextPageArgs<
    Procedure<
      TDefinition,
      TContext,
      TOutput,
      THandler,
      TDefaults,
      TErrorCatalog,
      TMiddlewareTerminalResult
    >,
    TDefinition extends { output: { response?: infer TParsedOutput } }
      ? TParsedOutput
      : ExtractProcedureHandlerData<THandler, TOutput>,
    TContext,
    TResult,
    TDefaults,
    TOnError,
    TOnValidationError
  >
) => NextPageHandler<
  Procedure<
    TDefinition,
    TContext,
    TOutput,
    THandler,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult
  >,
  | TResult
  | Awaited<ReturnType<TOnError>>
  | (TOnValidationError extends ProcedurePageOnValidationError
      ? Awaited<ReturnType<TOnValidationError>>
      : never)
>;

type ProcedureBuilderNextPageCarrier<
  TDefinition extends ProcedureDefinition,
  TErrorCatalog extends RpcErrorCatalog,
  TMiddlewareTerminalResult,
> = {
  readonly definition: TDefinition;
  readonly errorCatalog: TErrorCatalog;
  readonly middlewares: readonly ProcedureMiddleware[];
  readonly handler?: undefined;
  readonly middlewareTerminalResult: TMiddlewareTerminalResult;
};

type ProcedureBuilderNextPageMethod<
  TDefinition extends ProcedureDefinition,
  TContext extends object,
  TDefaults,
  TErrorCatalog extends RpcErrorCatalog,
  TMiddlewareTerminalResult,
> = <
  TResult = unknown,
  TOnError extends ProcedurePageOnError = ExtractProcedureSharedPageOnError<TDefaults>,
  TOnValidationError extends ProcedurePageOnValidationError | undefined =
    ExtractProcedureSharedPageOnValidationError<TDefaults>,
>(
  ...args: ProcedureNextPageArgs<
    ProcedureBuilderNextPageCarrier<TDefinition, TErrorCatalog, TMiddlewareTerminalResult>,
    never,
    TContext,
    TResult,
    TDefaults,
    TOnError,
    TOnValidationError
  >
) => NextPageHandler<
  ProcedureBuilderNextPageCarrier<TDefinition, TErrorCatalog, TMiddlewareTerminalResult>,
  | TResult
  | Awaited<ReturnType<TOnError>>
  | (TOnValidationError extends ProcedurePageOnValidationError
      ? Awaited<ReturnType<TOnValidationError>>
      : never)
>;

/** Handled procedure value returned by `.handle(...)`, with route and page terminal adapters. */
export type Procedure<
  TDefinition extends ProcedureDefinition = EmptyProcedureDefinition,
  TContext extends object = Record<never, never>,
  TOutput = ExtractProcedureOutput<TDefinition>,
  THandler extends (...args: never[]) => ProcedureAnyHandlerResult<TOutput> = ProcedureHandler<
    ExtractValidationSchema<TDefinition>,
    InferProcedureParams<TDefinition>,
    TContext,
    TOutput,
    DefaultRpcErrorCatalog
  >,
  TDefaults = undefined,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TMiddlewareTerminalResult = never,
> = ProcedureBase<
  TDefinition,
  TContext,
  TOutput,
  TErrorCatalog,
  THandler,
  TMiddlewareTerminalResult
> &
  Omit<
    ProcedureRouteTerminalMethods<
      TDefinition,
      TContext,
      TOutput,
      THandler,
      TDefaults,
      TErrorCatalog,
      TMiddlewareTerminalResult
    > & {
      page: ProcedureNextPageMethod<
        TDefinition,
        TContext,
        TOutput,
        THandler,
        TDefaults,
        TErrorCatalog,
        TMiddlewareTerminalResult
      >;
    },
    UnavailableProcedureTerminalKeys<TDefinition, TDefaults, THandler, TMiddlewareTerminalResult>
  >;

type HasProcedureOutput<TDefinition extends ProcedureDefinition> = TDefinition extends {
  output: ProcedureOutputContract;
}
  ? true
  : false;

type HasProcedureRoute<TDefinition extends ProcedureDefinition> = TDefinition extends {
  route: ProcedureRouteBinding;
}
  ? true
  : false;

type HasProcedureDefaults<TDefaults> = [TDefaults] extends [undefined] ? false : true;
type ProcedureDefaultsArg<TDefaults, TErrorCatalog extends RpcErrorCatalog> =
  TDefaults extends ProcedureDefaults<TErrorCatalog> ? TDefaults : ProcedureDefaults<TErrorCatalog>;

type ExtractProcedureAdapterMode<TDefaults> = TDefaults extends {
  page: { onError: ProcedurePageOnError };
}
  ? TDefaults extends {
      route: { onError: ProcedureOnError };
    }
    ? "neutral"
    : "page"
  : TDefaults extends {
        route: { onError: ProcedureOnError };
      }
    ? "route"
    : "neutral";

/** Shared defaults for route procedure presets created with `createRouteProcedure(...)`. */
export type CreateRouteProcedureOptions<
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TOnError extends ProcedureOnError<ProcedureOnErrorResult, DefineRpcErrors<TErrorCatalog>> =
    ProcedureOnError<ProcedureOnErrorResult, DefineRpcErrors<TErrorCatalog>>,
  TOnValidationError extends
    | ProcedureValidationErrorHandler<
        ProcedureInputTarget,
        unknown,
        ProcedureValidationErrorHandlerResult,
        DefineRpcErrors<TErrorCatalog>
      >
    | undefined =
    | ProcedureValidationErrorHandler<
        ProcedureInputTarget,
        unknown,
        ProcedureValidationErrorHandlerResult,
        DefineRpcErrors<TErrorCatalog>
      >
    | undefined,
> = {
  errors?: TErrorCatalog;
  onError: TOnError;
  onValidationError?: TOnValidationError;
};

/** Shared defaults for page procedure presets created with `createPageProcedure(...)`. */
export type CreatePageProcedureOptions<
  TOnError extends ProcedurePageOnError = ProcedurePageOnError,
  TOnValidationError extends ProcedurePageOnValidationError | undefined =
    | ProcedurePageOnValidationError
    | undefined,
> = {
  onError: TOnError;
  onValidationError?: TOnValidationError;
};

type HasProcedureMeta<TDefinition extends ProcedureDefinition> = TDefinition extends {
  meta: RpcMeta;
}
  ? true
  : false;

type HasProcedureInput<TDefinition extends ProcedureDefinition> = TDefinition extends {
  input: ProcedureInputContract;
}
  ? true
  : false;

type HasProcedureBodyInput<TDefinition extends ProcedureDefinition> =
  HasProcedureInputContractTarget<TDefinition, "json"> extends true
    ? true
    : HasProcedureInputContractTarget<TDefinition, "formData"> extends true
      ? true
      : false;

type IsProcedurePageTerminalAvailable<
  TDefinition extends ProcedureDefinition,
  TDefaults,
  THandler,
  TMiddlewareTerminalResult,
> =
  ExtractProcedureAdapterMode<TDefaults> extends "route"
    ? false
    : HasProcedureOutput<TDefinition> extends true
      ? [THandler] extends [never]
        ? false
        : IsProcedurePageRouteAvailable<TDefinition, THandler, TMiddlewareTerminalResult>
      : IsProcedurePageRouteAvailable<TDefinition, THandler, TMiddlewareTerminalResult>;

type IsProcedurePageRouteAvailable<
  TDefinition extends ProcedureDefinition,
  THandler,
  TMiddlewareTerminalResult,
> =
  HasProcedureRoute<TDefinition> extends true
    ? HasBoundRouteParams<TDefinition> extends true
      ? HasValidatedParams<TDefinition> extends true
        ? IsProcedurePageInputAndResultCompatible<TDefinition, THandler, TMiddlewareTerminalResult>
        : false
      : IsProcedurePageInputAndResultCompatible<TDefinition, THandler, TMiddlewareTerminalResult>
    : false;

type IsProcedurePageInputAndResultCompatible<
  TDefinition extends ProcedureDefinition,
  THandler,
  TMiddlewareTerminalResult,
> =
  HasProcedureBodyInput<TDefinition> extends true
    ? false
    : HasPageIncompatibleTerminalResult<
          THandler extends (...args: never[]) => infer TResult ? TResult : never
        > extends true
      ? false
      : HasPageIncompatibleTerminalResult<TMiddlewareTerminalResult> extends true
        ? false
        : true;

type UnavailableProcedureRouteTerminalKeys<TDefinition extends ProcedureDefinition, TDefaults> =
  ExtractProcedureAdapterMode<TDefaults> extends "page"
    ? Lowercase<RouteMethod>
    : HasProcedureRoute<TDefinition> extends true
      ? HasProcedureBodyInput<TDefinition> extends true
        ? "get" | "head"
        : never
      : Lowercase<RouteMethod>;

type UnavailableProcedureTerminalKeys<
  TDefinition extends ProcedureDefinition,
  TDefaults,
  THandler,
  TMiddlewareTerminalResult,
> =
  | UnavailableProcedureRouteTerminalKeys<TDefinition, TDefaults>
  | (IsProcedurePageTerminalAvailable<
      TDefinition,
      TDefaults,
      THandler,
      TMiddlewareTerminalResult
    > extends true
      ? never
      : "page");

type HasProcedureConfiguration<
  TDefinition extends ProcedureDefinition,
  TDefaults,
  THasMiddleware extends boolean,
> =
  | HasProcedureDefaults<TDefaults>
  | HasProcedureMeta<TDefinition>
  | HasProcedureRoute<TDefinition>
  | HasProcedureOutput<TDefinition>
  | HasProcedureInput<TDefinition>
  | THasMiddleware;

type UsedProcedureBuilderMethodKeys<
  TDefinition extends ProcedureDefinition,
  TDefaults,
  THasMiddleware extends boolean,
  TAllowPresetMethods extends boolean,
> =
  | (TAllowPresetMethods extends false ? "defaults" | "errors" : never)
  | (HasProcedureDefaults<TDefaults> extends true ? "defaults" : never)
  | (true extends HasProcedureConfiguration<TDefinition, TDefaults, THasMiddleware>
      ? "errors"
      : never)
  | (IsProcedurePageTerminalAvailable<TDefinition, TDefaults, never, never> extends true
      ? never
      : "page")
  | (HasProcedureRoute<TDefinition> extends true ? "forRoute" : never)
  | (HasProcedureOutput<TDefinition> extends true ? "output" : never)
  | {
      [K in ProcedureInputTarget]: HasProcedureInputContractTarget<TDefinition, K> extends true
        ? K extends "json" | "formData"
          ? "json" | "formData"
          : K
        : never;
    }[ProcedureInputTarget];

/** Chainable builder used to declare procedure input, output, middleware, and terminal adapters. */
export type ProcedureBuilder<
  TDefinition extends ProcedureDefinition = EmptyProcedureDefinition,
  TContext extends object = Record<never, never>,
  TDefaults = undefined,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TMiddlewareTerminalResult = never,
  THasMiddleware extends boolean = false,
  TAllowPresetMethods extends boolean = true,
> = Omit<
  ProcedureBuilderMethods<
    TDefinition,
    TContext,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  >,
  UsedProcedureBuilderMethodKeys<TDefinition, TDefaults, THasMiddleware, TAllowPresetMethods>
>;

/** Builder shape exposed by the bare `procedure` export. */
export type BareProcedureBuilder = ProcedureBuilder<
  EmptyProcedureDefinition,
  Record<never, never>,
  undefined,
  DefaultRpcErrorCatalog,
  never,
  false,
  false
>;

type ProcedureInputSchemas<
  TDefinition extends ProcedureDefinition,
  TSchema extends StandardSchemaV1,
> = {
  /** Validates dynamic route params before middleware and handlers run. */
  params: BoundRouteParamsSchemaArg<TDefinition, TSchema>;
  /** Validates URL query/search params before middleware and handlers run. */
  query: TSchema;
  /** Validates a JSON request body. Not available for `GET`, `HEAD`, or page procedures. */
  json: BodyContractSchemaArg<TDefinition, "json", TSchema>;
  /** Validates a multipart or urlencoded `FormData` body. */
  formData: BodyContractSchemaArg<TDefinition, "formData", TSchema>;
  /** Validates selected request headers. */
  headers: TSchema;
  /** Validates request cookies parsed from the `Cookie` header. */
  cookies: TSchema;
};

type ProcedureInputMethods<
  TDefinition extends ProcedureDefinition = EmptyProcedureDefinition,
  TContext extends object = Record<never, never>,
  TDefaults = undefined,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TMiddlewareTerminalResult = never,
  THasMiddleware extends boolean = false,
  TAllowPresetMethods extends boolean = true,
> = {
  [TTarget in keyof ProcedureInputSchemas<TDefinition, StandardSchemaV1>]: {
    validate<
      TSchema extends StandardSchemaV1,
      TResult extends BuilderInputValidationErrorResult<TDefaults> = NoValidationErrorHook,
    >(
      schema: ProcedureInputSchemas<TDefinition, TSchema>[TTarget],
      options?: BuilderInputOptions<
        TDefaults,
        TTarget,
        InferSchemaInput<TSchema>,
        TResult,
        TErrorCatalog
      >,
    ): ProcedureBuilder<
      ExtendProcedureInputDefinition<TDefinition, TTarget, TSchema, TResult, TDefaults>,
      TContext,
      TDefaults,
      TErrorCatalog,
      TMiddlewareTerminalResult,
      THasMiddleware,
      TAllowPresetMethods
    >;
  }["validate"];
};

interface ProcedureBuilderMethods<
  TDefinition extends ProcedureDefinition = EmptyProcedureDefinition,
  TContext extends object = Record<never, never>,
  TDefaults = undefined,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TMiddlewareTerminalResult = never,
  THasMiddleware extends boolean = false,
  TAllowPresetMethods extends boolean = true,
> extends ProcedureInputMethods<
  TDefinition,
  TContext,
  TDefaults,
  TErrorCatalog,
  TMiddlewareTerminalResult,
  THasMiddleware,
  TAllowPresetMethods
> {
  /** Declares or overrides the error catalog before other builder configuration. */
  errors<const TNextErrorCatalog extends RpcErrorCatalog>(
    errorCatalog: TNextErrorCatalog,
  ): ProcedureBuilder<
    TDefinition,
    TContext,
    TDefaults,
    DefineRpcErrors<TNextErrorCatalog>,
    TMiddlewareTerminalResult,
    true,
    TAllowPresetMethods
  >;

  /** Applies shared route and/or page defaults such as `onError` handlers. */
  defaults<const TSharedDefaults>(
    defaults: ProcedureDefaultsArg<TSharedDefaults, TErrorCatalog>,
  ): ProcedureBuilder<
    TDefinition,
    TContext,
    TSharedDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  >;

  /** Attaches lightweight metadata that can be read with `getRouteMeta(...)`. */
  meta<TMeta extends RpcMeta>(
    meta: TMeta,
  ): ProcedureBuilder<
    MergeProcedureDefinition<TDefinition, { meta: TMeta }>,
    TContext,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  >;

  /** Binds the builder to a generated sibling `routeContract`. */
  forRoute<TRouteContract extends ProcedureRouteContract>(
    routeContract: BoundRouteContractArg<TDefinition, TRouteContract>,
  ): ProcedureBuilder<
    MergeProcedureDefinition<
      TDefinition,
      {
        route: ProcedureRouteBinding<TRouteContract["pathname"], TRouteContract["params"]>;
      }
    >,
    TContext,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  >;

  /** Declares and runtime-validates the success body schema for the procedure. */
  output<TSchema extends StandardSchemaV1>(
    schema: TSchema,
  ): ProcedureBuilder<
    MergeProcedureDefinition<
      TDefinition,
      {
        output: ProcedureOutputContract<InferSchemaOutput<TSchema>, InferSchemaInput<TSchema>>;
      }
    >,
    TContext,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  >;

  /** Adds middleware and shallow-merges returned `ctx`, replacing values at matching keys. */
  use<
    TMiddleware extends ProcedureMiddleware<
      ExtractValidationSchema<TDefinition>,
      InferProcedureParams<TDefinition>,
      TContext,
      object,
      TErrorCatalog,
      ExtractProcedureAdapterMode<TDefaults>
    >,
  >(
    middleware: TMiddleware,
  ): ProcedureBuilder<
    MergeProcedureDefinitionWithMiddleware<TDefinition, TMiddleware, TContext>,
    MergeProcedureMiddlewareContext<TContext, TMiddleware>,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult | ExtractProcedureMiddlewareTerminalResult<TMiddleware>,
    true,
    TAllowPresetMethods
  >;

  /** Adds the final handler, after which route method terminals become available. */
  handle<
    THandler extends ProcedureHandler<
      ExtractValidationSchema<TDefinition>,
      InferProcedureParams<TDefinition>,
      TContext,
      ExtractProcedureOutput<TDefinition>,
      TErrorCatalog,
      ExtractProcedureAdapterMode<TDefaults>
    >,
  >(
    ...args: ProcedureHandleArgs<
      TDefinition,
      TContext,
      ExtractProcedureAdapterMode<TDefaults>,
      TErrorCatalog,
      THandler
    >
  ): Procedure<
    TDefinition,
    TContext,
    ExtractProcedureOutput<TDefinition>,
    THandler,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult
  >;

  /** Adapts a route-bound page procedure directly to a Next.js page export. */
  page: ProcedureBuilderNextPageMethod<
    TDefinition,
    TContext,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult
  >;
}

const createProcedureBuilder = <
  TDefinition extends ProcedureDefinition,
  TContext extends object,
  TDefaults,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TMiddlewareTerminalResult = never,
  THasMiddleware extends boolean = false,
  TAllowPresetMethods extends boolean = true,
>(
  definition: TDefinition,
  middlewares: readonly ProcedureMiddleware[] = [],
  defaults?: TDefaults,
  errorCatalog?: TErrorCatalog,
  hasMiddleware?: THasMiddleware,
): ProcedureBuilder<
  TDefinition,
  TContext,
  TDefaults,
  TErrorCatalog,
  TMiddlewareTerminalResult,
  THasMiddleware,
  TAllowPresetMethods
> => {
  const resolvedErrorCatalog = errorCatalog ?? (defaultRpcErrorCatalog as unknown as TErrorCatalog);
  const hasBuilderConfiguration =
    hasMiddleware === true ||
    defaults !== undefined ||
    middlewares.length > 0 ||
    definition.meta !== undefined ||
    definition.route !== undefined ||
    definition.input !== undefined ||
    definition.output !== undefined;

  const inputMethod =
    <TTarget extends ProcedureInputTarget>(target: TTarget) =>
    <
      TSchema extends StandardSchemaV1,
      TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
        NoValidationErrorHook,
    >(
      schema: TSchema,
      options?: BuilderInputOptions<
        TDefaults,
        TTarget,
        InferSchemaInput<TSchema>,
        TOnValidationErrorResult,
        TErrorCatalog
      >,
    ): ProcedureBuilder<
      ExtendProcedureInputDefinition<
        TDefinition,
        TTarget,
        TSchema,
        TOnValidationErrorResult,
        TDefaults
      >,
      TContext,
      TDefaults,
      TErrorCatalog,
      TMiddlewareTerminalResult,
      THasMiddleware,
      TAllowPresetMethods
    > => {
      const pageOptions = isPageInputOptions(defaults, options);

      return createProcedureBuilder(
        withProcedureStep(
          withProcedureInputContract(
            definition,
            target,
            schema,
            pageOptions ? undefined : options,
            pageOptions ? options : undefined,
          ),
          { target },
        ) as unknown as ExtendProcedureInputDefinition<
          TDefinition,
          TTarget,
          TSchema,
          TOnValidationErrorResult,
          TDefaults
        >,
        middlewares,
        defaults,
        resolvedErrorCatalog,
        hasMiddleware,
      );
    };

  const withErrors = <const TNextErrorCatalog extends RpcErrorCatalog>(
    nextErrorCatalog: TNextErrorCatalog,
  ): ProcedureBuilder<
    TDefinition,
    TContext,
    TDefaults,
    DefineRpcErrors<TNextErrorCatalog>,
    TMiddlewareTerminalResult,
    true,
    TAllowPresetMethods
  > => {
    if (hasBuilderConfiguration) {
      throw new Error("Procedure errors must be declared before other procedure configuration.");
    }

    return createProcedureBuilder(
      definition,
      middlewares,
      defaults,
      defineRpcErrors(nextErrorCatalog),
      true,
    );
  };

  const withDefaults = <const TSharedDefaults>(
    nextDefaults: ProcedureDefaultsArg<TSharedDefaults, TErrorCatalog>,
  ): ProcedureBuilder<
    TDefinition,
    TContext,
    TSharedDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  > => {
    if (defaults !== undefined) {
      throw new Error("Procedure defaults have already been declared.");
    }

    return createProcedureBuilder(
      definition,
      middlewares,
      nextDefaults as TSharedDefaults,
      resolvedErrorCatalog,
      hasMiddleware,
    );
  };

  const withMeta = <TMeta extends RpcMeta>(
    meta: TMeta,
  ): ProcedureBuilder<
    MergeProcedureDefinition<TDefinition, { meta: TMeta }>,
    TContext,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  > => {
    return createProcedureBuilder(
      withProcedureMeta(definition, meta),
      middlewares,
      defaults,
      resolvedErrorCatalog,
      hasMiddleware,
    );
  };

  const withRoute = <TRouteContract extends ProcedureRouteContract>(
    routeContract: BoundRouteContractArg<TDefinition, TRouteContract>,
  ): ProcedureBuilder<
    MergeProcedureDefinition<
      TDefinition,
      {
        route: ProcedureRouteBinding<TRouteContract["pathname"], TRouteContract["params"]>;
      }
    >,
    TContext,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  > => {
    return createProcedureBuilder(
      withProcedureRouteBinding<TDefinition, TRouteContract>(definition, routeContract),
      middlewares,
      defaults,
      resolvedErrorCatalog,
      hasMiddleware,
    );
  };

  const withOutput = <TSchema extends StandardSchemaV1>(
    schema: TSchema,
  ): ProcedureBuilder<
    MergeProcedureDefinition<
      TDefinition,
      { output: ProcedureOutputContract<InferSchemaOutput<TSchema>, InferSchemaInput<TSchema>> }
    >,
    TContext,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  > => {
    return createProcedureBuilder(
      withProcedureOutput<
        TDefinition,
        InferSchemaOutput<TSchema>,
        TSchema,
        InferSchemaInput<TSchema>
      >(definition, schema),
      middlewares,
      defaults,
      resolvedErrorCatalog,
      hasMiddleware,
    );
  };

  const withMiddleware = <
    TMiddleware extends ProcedureMiddleware<
      ExtractValidationSchema<TDefinition>,
      InferProcedureParams<TDefinition>,
      TContext,
      object,
      TErrorCatalog,
      ExtractProcedureAdapterMode<TDefaults>
    >,
  >(
    middleware: TMiddleware,
  ): ProcedureBuilder<
    MergeProcedureDefinitionWithMiddleware<TDefinition, TMiddleware, TContext>,
    MergeProcedureMiddlewareContext<TContext, TMiddleware>,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult | ExtractProcedureMiddlewareTerminalResult<TMiddleware>,
    true,
    TAllowPresetMethods
  > => {
    return createProcedureBuilder(
      withProcedureStep(definition, { middleware: middlewares.length }),
      [...middlewares, middleware as unknown as ProcedureMiddleware],
      defaults,
      resolvedErrorCatalog,
      true,
    ) as ProcedureBuilder<
      MergeProcedureDefinitionWithMiddleware<TDefinition, TMiddleware, TContext>,
      MergeProcedureMiddlewareContext<TContext, TMiddleware>,
      TDefaults,
      TErrorCatalog,
      TMiddlewareTerminalResult | ExtractProcedureMiddlewareTerminalResult<TMiddleware>,
      true,
      TAllowPresetMethods
    >;
  };

  const resolveDefaults = (mode: "route" | "page", options: unknown) => {
    if (!defaults || typeof defaults !== "object" || !(mode in defaults)) return options;
    const shared = (defaults as Partial<ProcedureSharedDefaults>)[mode];
    if (!shared) return options;

    // An explicit undefined disables the corresponding default hook.
    const overrides = options && typeof options === "object" ? options : {};

    return {
      ...(options as object),
      onError: "onError" in overrides ? overrides.onError : shared.onError,
      onValidationError:
        "onValidationError" in overrides ? overrides.onValidationError : shared.onValidationError,
    };
  };

  const createPageTerminal = () =>
    ((render: unknown, options: unknown) => {
      const pageProcedure = {
        definition,
        errorCatalog: resolvedErrorCatalog,
        middlewares,
        middlewareTerminalResult: undefined as TMiddlewareTerminalResult,
      } as ProcedureBuilderNextPageCarrier<TDefinition, TErrorCatalog, TMiddlewareTerminalResult>;

      return adaptProcedureToNextPage(
        pageProcedure as never,
        render as never,
        resolveDefaults("page", options ?? {}) as never,
      );
    }) as unknown as ProcedureBuilderNextPageMethod<
      TDefinition,
      TContext,
      TDefaults,
      TErrorCatalog,
      TMiddlewareTerminalResult
    >;

  return {
    errors: withErrors,
    defaults: withDefaults,
    meta: withMeta,
    forRoute: withRoute,
    params: inputMethod("params"),
    query: inputMethod("query"),
    json: inputMethod("json"),
    formData: inputMethod("formData"),
    headers: inputMethod("headers"),
    cookies: inputMethod("cookies"),
    output: withOutput,
    use: withMiddleware,
    page: createPageTerminal(),
    handle: (...args) => {
      const routeMethod = <TMethod extends RouteMethod>(method: TMethod) =>
        ((options: unknown) =>
          adaptProcedureToNextRoute(
            handledProcedure as never,
            resolveDefaults("route", { ...(options as object), method }) as never,
          )) as unknown as ProcedureNextRouteMethod<
          TDefinition,
          TContext,
          ExtractProcedureOutput<TDefinition>,
          (typeof args)[0],
          TDefaults,
          TErrorCatalog,
          TMiddlewareTerminalResult,
          TMethod
        >;

      const handledProcedure = {
        definition,
        errorCatalog: resolvedErrorCatalog,
        middlewares,
        handler: args[0],
        middlewareTerminalResult: undefined as TMiddlewareTerminalResult,
        get: routeMethod("GET"),
        post: routeMethod("POST"),
        put: routeMethod("PUT"),
        patch: routeMethod("PATCH"),
        delete: routeMethod("DELETE"),
        head: routeMethod("HEAD"),
        page: ((render: unknown, options: unknown) =>
          adaptProcedureToNextPage(
            handledProcedure as never,
            render as never,
            resolveDefaults("page", options ?? {}) as never,
          )) as unknown as ProcedureNextPageMethod<
          TDefinition,
          TContext,
          ExtractProcedureOutput<TDefinition>,
          (typeof args)[0],
          TDefaults,
          TErrorCatalog,
          TMiddlewareTerminalResult
        >,
      } as Procedure<
        TDefinition,
        TContext,
        ExtractProcedureOutput<TDefinition>,
        (typeof args)[0],
        TDefaults,
        TErrorCatalog,
        TMiddlewareTerminalResult
      >;

      return handledProcedure;
    },
  } as ProcedureBuilderMethods<
    TDefinition,
    TContext,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  > as ProcedureBuilder<
    TDefinition,
    TContext,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    THasMiddleware,
    TAllowPresetMethods
  >;
};

/**
 * Creates a reusable route procedure preset with shared error handling.
 *
 * Prefer exporting one app-level preset, such as `appRouteProcedure`, and then continuing the
 * builder chain in each `route.ts` file.
 */
export function createRouteProcedure<
  const TErrorCatalog extends RpcErrorCatalog,
  const TOnError extends ProcedureOnError<ProcedureOnErrorResult, DefineRpcErrors<TErrorCatalog>>,
>(
  options: CreateRouteProcedureOptions<TErrorCatalog, TOnError, undefined> & {
    errors: TErrorCatalog;
  },
): ProcedureBuilder<
  EmptyProcedureDefinition,
  Record<never, never>,
  ProcedureSharedRouteDefaults<DefineRpcErrors<TErrorCatalog>, TOnError, undefined>,
  DefineRpcErrors<TErrorCatalog>
>;
export function createRouteProcedure<
  const TOnError extends ProcedureOnError<ProcedureOnErrorResult, DefaultRpcErrorCatalog>,
>(
  options: Omit<CreateRouteProcedureOptions<DefaultRpcErrorCatalog, TOnError, undefined>, "errors">,
): ProcedureBuilder<
  EmptyProcedureDefinition,
  Record<never, never>,
  ProcedureSharedRouteDefaults<DefaultRpcErrorCatalog, TOnError, undefined>,
  DefaultRpcErrorCatalog
>;
export function createRouteProcedure<
  const TErrorCatalog extends RpcErrorCatalog,
  const TOnError extends ProcedureOnError<ProcedureOnErrorResult, DefineRpcErrors<TErrorCatalog>>,
  const TOnValidationError extends
    | ProcedureValidationErrorHandler<
        ProcedureInputTarget,
        unknown,
        ProcedureValidationErrorHandlerResult,
        DefineRpcErrors<TErrorCatalog>
      >
    | undefined =
    | ProcedureValidationErrorHandler<
        ProcedureInputTarget,
        unknown,
        ProcedureValidationErrorHandlerResult,
        DefineRpcErrors<TErrorCatalog>
      >
    | undefined,
>(
  options: CreateRouteProcedureOptions<TErrorCatalog, TOnError, TOnValidationError> & {
    errors: TErrorCatalog;
  },
): ProcedureBuilder<
  EmptyProcedureDefinition,
  Record<never, never>,
  ProcedureSharedRouteDefaults<DefineRpcErrors<TErrorCatalog>, TOnError, TOnValidationError>,
  DefineRpcErrors<TErrorCatalog>
>;
export function createRouteProcedure<
  const TOnError extends ProcedureOnError<ProcedureOnErrorResult, DefaultRpcErrorCatalog>,
  const TOnValidationError extends
    | ProcedureValidationErrorHandler<
        ProcedureInputTarget,
        unknown,
        ProcedureValidationErrorHandlerResult,
        DefaultRpcErrorCatalog
      >
    | undefined =
    | ProcedureValidationErrorHandler<
        ProcedureInputTarget,
        unknown,
        ProcedureValidationErrorHandlerResult,
        DefaultRpcErrorCatalog
      >
    | undefined,
>(
  options: Omit<
    CreateRouteProcedureOptions<DefaultRpcErrorCatalog, TOnError, TOnValidationError>,
    "errors"
  >,
): ProcedureBuilder<
  EmptyProcedureDefinition,
  Record<never, never>,
  ProcedureSharedRouteDefaults<DefaultRpcErrorCatalog, TOnError, TOnValidationError>,
  DefaultRpcErrorCatalog
>;
export function createRouteProcedure(
  options: CreateRouteProcedureOptions<
    RpcErrorCatalog,
    ProcedureOnError<ProcedureOnErrorResult, RpcErrorCatalog>,
    | ProcedureValidationErrorHandler<
        ProcedureInputTarget,
        unknown,
        ProcedureValidationErrorHandlerResult,
        RpcErrorCatalog
      >
    | undefined
  >,
  // oxlint-disable-next-line typescript/no-explicit-any -- Overload implementation must cover specialized route procedure builder return types.
): any {
  const errorCatalog =
    options.errors === undefined ? defaultRpcErrorCatalog : defineRpcErrors(options.errors);

  return createProcedureBuilder<
    EmptyProcedureDefinition,
    Record<never, never>,
    ProcedureSharedRouteDefaults<
      RpcErrorCatalog,
      ProcedureOnError<ProcedureOnErrorResult, RpcErrorCatalog>,
      | ProcedureValidationErrorHandler<
          ProcedureInputTarget,
          unknown,
          ProcedureValidationErrorHandlerResult,
          RpcErrorCatalog
        >
      | undefined
    >,
    RpcErrorCatalog
  >(
    {},
    [],
    {
      route: {
        onError: options.onError,
        onValidationError: options.onValidationError,
      },
    },
    errorCatalog,
  );
}

/**
 * Creates a reusable page procedure preset with shared page error handling.
 *
 * Use this separately from route presets because page procedures render React output and expose
 * page navigation helpers instead of HTTP response helpers.
 */
export function createPageProcedure<
  const TOnError extends ProcedurePageOnError,
  const TOnValidationError extends ProcedurePageOnValidationError,
>(
  options: CreatePageProcedureOptions<TOnError, TOnValidationError> & {
    onValidationError: TOnValidationError;
  },
): ProcedureBuilder<
  EmptyProcedureDefinition,
  Record<never, never>,
  ProcedureSharedPageDefaults<TOnError, TOnValidationError>
>;
export function createPageProcedure<const TOnError extends ProcedurePageOnError>(
  options: CreatePageProcedureOptions<TOnError, undefined>,
): ProcedureBuilder<
  EmptyProcedureDefinition,
  Record<never, never>,
  ProcedureSharedPageDefaults<TOnError, undefined>
>;
export function createPageProcedure(
  options: CreatePageProcedureOptions<
    ProcedurePageOnError,
    ProcedurePageOnValidationError | undefined
  >,
  // oxlint-disable-next-line typescript/no-explicit-any -- Overload implementation must cover specialized page procedure builder return types.
): any {
  return createProcedureBuilder<
    EmptyProcedureDefinition,
    Record<never, never>,
    ProcedureSharedPageDefaults<ProcedurePageOnError, ProcedurePageOnValidationError | undefined>
  >({}, [], {
    page: {
      onError: options.onError,
      onValidationError: options.onValidationError,
    },
  });
}

const internalProcedure = createProcedureBuilder<
  EmptyProcedureDefinition,
  Record<never, never>,
  undefined,
  DefaultRpcErrorCatalog,
  never,
  false,
  true
>({});

const { defaults: _defaults, errors: _errors, ...bareProcedure } = internalProcedure;

/** Bare procedure builder for route-local composition without shared presets. */
export const procedure = bareProcedure as BareProcedureBuilder;
