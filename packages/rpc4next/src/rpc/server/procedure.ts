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

// oxlint-disable-next-line typescript/no-explicit-any -- Procedure error handlers must preserve user-defined error catalog variance.
type AnyProcedureOnError<TErrorCatalog extends RpcErrorCatalog = any> = ProcedureOnError<
  // oxlint-disable-next-line typescript/no-explicit-any -- Procedure callbacks intentionally accept any user result type.
  any,
  TErrorCatalog
>;

// oxlint-disable-next-line typescript/no-explicit-any -- Validation hooks accept arbitrary target/value/result combinations from user schemas.
type AnyProcedureValidationErrorHandler<TErrorCatalog extends RpcErrorCatalog = any> =
  // oxlint-disable-next-line typescript/no-explicit-any -- Validation hooks intentionally accept arbitrary user schema shapes.
  ProcedureValidationErrorHandler<any, any, any, TErrorCatalog>;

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

/** Named context intersection retained in inferred procedure declarations. */
export type ProcedureContextAddition<
  TContext extends object,
  TExtension extends object,
> = TContext & TExtension;

/** Context before or after an optional middleware extension, kept named in declarations. */
export type ProcedureContextUpdate<TContext extends object, TExtension extends object> =
  | TContext
  | MergeProcedureContext<TContext, TExtension>;

type RequiredProcedureContextProperties<TContext extends object> = {
  [TKey in keyof TContext as {} extends Pick<TContext, TKey> ? never : TKey]: TContext[TKey];
};

type MaterializeProcedureContext<TContext extends object> = {
  [TKey in keyof TContext]: TContext[TKey];
};

type ProcedureContextKeyName<TKey extends PropertyKey> = TKey extends number
  ? number extends TKey
    ? TKey
    : `${TKey}`
  : TKey;

type ProcedureContextNumericKey<TKey extends PropertyKey> = TKey extends number
  ? TKey
  : TKey extends "NaN" | "Infinity" | "-Infinity"
    ? number
    : TKey extends string
      ? TKey extends `${infer TNumber extends number}`
        ? `${TNumber}` extends TKey
          ? TNumber
          : {} extends Record<TKey, unknown>
            ? number
            : never
        : {} extends Record<TKey, unknown>
          ? [TKey & `${number}`] extends [never]
            ? never
            : number
          : never
      : never;

type NormalizedProcedureContextKeysOverlap<
  TLeft extends PropertyKey,
  TRight extends PropertyKey,
> = [TLeft & TRight] extends [never]
  ? string extends TLeft
    ? [Extract<TRight, number>] extends [never]
      ? false
      : true
    : string extends TRight
      ? [Extract<TLeft, number>] extends [never]
        ? false
        : true
      : number extends TLeft
        ? [ProcedureContextNumericKey<TRight>] extends [never]
          ? false
          : true
        : number extends TRight
          ? [ProcedureContextNumericKey<TLeft>] extends [never]
            ? false
            : true
          : false
  : true;

type ProcedureContextKeysOverlap<
  TLeft extends PropertyKey,
  TRight extends PropertyKey,
> = NormalizedProcedureContextKeysOverlap<
  ProcedureContextKeyName<TLeft>,
  ProcedureContextKeyName<TRight>
>;

type MatchingProcedureContextKeys<TContext extends object, TKey extends PropertyKey> = {
  [TCandidate in keyof TContext]-?: ProcedureContextKeysOverlap<TCandidate, TKey> extends false
    ? never
    : TCandidate;
}[keyof TContext];

type ProcedureContextValueAt<
  TContext extends object,
  TKey extends PropertyKey,
> = TContext extends unknown
  ? TKey extends keyof TContext
    ? TContext[TKey]
    : TContext[MatchingProcedureContextKeys<TContext, TKey>]
  : never;

type MergeExistingProcedureContext<TContext extends object, TExtension extends object> = {
  [TKey in keyof TContext]: TKey extends keyof RequiredProcedureContextProperties<TExtension>
    ? TExtension[TKey & keyof TExtension]
    : TContext[TKey] | ProcedureContextValueAt<TExtension, TKey>;
};

type MergeExtensionProcedureContext<TContext extends object, TExtension extends object> = {
  [TKey in keyof TExtension]: TKey extends keyof RequiredProcedureContextProperties<TExtension>
    ? TExtension[TKey]
    : TExtension[TKey] | ProcedureContextValueAt<TContext, TKey>;
};

// JavaScript stores numeric property keys using their string identities.
type NormalizeProcedureContextKeys<TContext extends object> = [
  Extract<keyof TContext, number>,
] extends [never]
  ? TContext
  : {
      [
        TKey in keyof TContext as TKey extends number
          ? number extends TKey
            ? TKey
            : `${TKey}`
          : TKey
      ]: TContext[TKey];
    };

type MergeProcedureContextMembers<TContext extends object, TExtension extends object> =
  ProcedureContextKeysOverlap<keyof TContext, keyof TExtension> extends false
    ? ProcedureContextAddition<TContext, TExtension>
    : [Exclude<keyof TContext, keyof RequiredProcedureContextProperties<TExtension>>] extends [
          never,
        ]
      ? TExtension
      : MaterializeProcedureContext<
          MergeExistingProcedureContext<TContext, TExtension> &
            MergeExtensionProcedureContext<TContext, TExtension>
        >;

// Distribute over both contexts to retain discriminated unions across later `.use()` calls.
type MergeProcedureContext<
  TContext extends object,
  TExtension extends object,
> = TContext extends unknown
  ? TExtension extends unknown
    ? MergeProcedureContextMembers<
        NormalizeProcedureContextKeys<TContext>,
        NormalizeProcedureContextKeys<TExtension>
      >
    : never
  : never;

type ProcedureContinuingExtension<TResult> = TResult extends Response
  ? never
  : TResult extends object
    ? [Extract<keyof RequiredProcedureContextProperties<TResult>, keyof ProcedureResult>] extends [
        never,
      ]
      ? TResult extends { ctx: infer TExtension extends object }
        ? TExtension
        : "ctx" extends keyof TResult
          ? Record<never, never> | Extract<TResult["ctx"], object>
          : Record<never, never>
      : never
    : Record<never, never>;

type ProcedureContinuingContext<TContext extends object, TResult> = TResult extends Response
  ? never
  : TResult extends object
    ? [Extract<keyof RequiredProcedureContextProperties<TResult>, keyof ProcedureResult>] extends [
        never,
      ]
      ? TResult extends { ctx: infer TExtension extends object }
        ? MergeProcedureContext<TContext, TExtension>
        : "ctx" extends keyof TResult
          ? TContext | MergeProcedureContext<TContext, Extract<TResult["ctx"], object>>
          : TContext
      : never
    : TContext;

type EmptyProcedureContextExtension<TExtension> = TExtension extends object
  ? [keyof TExtension] extends [never]
    ? true
    : never
  : never;

type NonEmptyProcedureContextExtension<TExtension> = TExtension extends object
  ? [keyof TExtension] extends [never]
    ? never
    : TExtension
  : never;

type ProcedureContextKeyIsUnion<TKey, TWhole = TKey> = TKey extends TWhole
  ? [TWhole] extends [TKey]
    ? false
    : true
  : never;

type SingleProcedureExtensionKey<
  TExtension,
  TKey extends PropertyKey = ProcedureContextKeys<TExtension>,
> = [TKey] extends [never]
  ? never
  : {} extends Record<TKey, unknown>
    ? never
    : true extends ProcedureContextKeyIsUnion<TKey>
      ? never
      : TKey;

type MergeProcedureFieldValues<TExisting, TValue> =
  | TExisting
  | (TValue extends unknown
      ? [MatchingProcedureValue<TExisting, TValue>] extends [never]
        ? TValue
        : never
      : never);

type FoldProcedureContextField<TContext extends object, TKey extends keyof TContext, TValue> = {
  [TProperty in keyof TContext]: TProperty extends TKey
    ? MergeProcedureFieldValues<TContext[TProperty], TValue>
    : {} extends Record<TProperty, unknown>
      ? ProcedureContextKeysOverlap<TProperty, TKey> extends false
        ? TContext[TProperty]
        : MergeProcedureFieldValues<TContext[TProperty], TValue>
      : TContext[TProperty];
};

// Factor single-key updates within each original variant, preserving other correlations.
type ProcedureRetainedContext<
  TContext extends object,
  TExtension extends object,
  TKey extends PropertyKey = SingleProcedureExtensionKey<TExtension>,
> = [TKey] extends [never]
  ? ProcedureContextUpdate<TContext, TExtension>
  : TContext extends unknown
    ? TKey extends keyof RequiredProcedureContextProperties<NormalizeProcedureContextKeys<TContext>>
      ? FoldProcedureContextField<
          NormalizeProcedureContextKeys<TContext>,
          TKey & keyof NormalizeProcedureContextKeys<TContext>,
          ProcedureContextValueAt<TExtension, TKey>
        >
      : ProcedureContextUpdate<TContext, TExtension>
    : never;

type ProcedureUpdatedContext<TContext extends object, TResult> = [
  EmptyProcedureContextExtension<ProcedureContinuingExtension<TResult>>,
] extends [never]
  ? ProcedureContinuingContext<TContext, TResult>
  : ProcedureRetainedContext<
      TContext,
      NonEmptyProcedureContextExtension<ProcedureContinuingExtension<TResult>>
    >;

type ProcedureContextTypesEqual<TLeft, TRight> =
  (<T>() => T extends TLeft ? 1 : 2) extends <T>() => T extends TRight ? 1 : 2 ? true : false;

type MatchingProcedureValue<TExisting, TValue> = TExisting extends unknown
  ? ProcedureContextTypesEqual<TExisting, TValue> extends true
    ? true
    : never
  : never;

type MatchingProcedureContextValue<
  TContext extends object,
  TKey extends PropertyKey,
  TValue,
> = TContext extends unknown
  ? MatchingProcedureValue<ProcedureContextValueAt<TContext, TKey>, TValue>
  : never;

type NewProcedureContextValue<
  TContext extends object,
  TKey extends PropertyKey,
  TValue,
> = TValue extends unknown
  ? [MatchingProcedureContextValue<TContext, TKey, TValue>] extends [never]
    ? true
    : never
  : never;

// A genuinely new value cannot reuse the old context; avoid comparing whole unions.
type NovelProcedureContextKeys<TContext extends object, TExtension> = TExtension extends object
  ? {
      [TKey in keyof TExtension]-?: [
        NewProcedureContextValue<TContext, TKey, TExtension[TKey]>,
      ] extends [never]
        ? never
        : TKey;
    }[keyof TExtension]
  : never;

// Reuse identical contexts so repeated conditional updates do not grow equivalent unions.
type ReuseProcedureContext<TContext extends object, TNextContext extends object> =
  ProcedureContextTypesEqual<TContext, TNextContext> extends true ? TContext : TNextContext;

type ProcedureContextKeys<TContext> = TContext extends object
  ? keyof NormalizeProcedureContextKeys<TContext>
  : never;

type ProcedureMiddlewareContextKeys<TResult> = TResult extends { ctx?: infer TExtension }
  ? ProcedureContextKeys<TExtension>
  : never;

// Collect callback unions before deciding whether every result terminates execution.
type MergeProcedureMiddlewareContext<TContext extends object, TMiddleware> = [TMiddleware] extends [
  (...args: never[]) => infer TResult,
]
  ? [ProcedureContinuingContext<TContext, Awaited<TResult>>] extends [never]
    ? TContext
    : ProcedureContextKeysOverlap<
          ProcedureContextKeys<TContext>,
          ProcedureMiddlewareContextKeys<Awaited<TResult>>
        > extends false
      ? ProcedureContextAddition<TContext, ProcedureContinuingExtension<Awaited<TResult>>>
      : [
            NovelProcedureContextKeys<TContext, ProcedureContinuingExtension<Awaited<TResult>>>,
          ] extends [never]
        ? ReuseProcedureContext<TContext, ProcedureUpdatedContext<TContext, Awaited<TResult>>>
        : ProcedureUpdatedContext<TContext, Awaited<TResult>>
  : TContext;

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

type ProcedureRouteTerminalMethods<
  TDefinition extends ProcedureDefinition,
  TContext extends object,
  TOutput,
  THandler extends (...args: never[]) => ProcedureAnyHandlerResult<TOutput>,
  TDefaults,
  TErrorCatalog extends RpcErrorCatalog,
  TMiddlewareTerminalResult,
> = {
  get: ProcedureNextRouteMethod<
    TDefinition,
    TContext,
    TOutput,
    THandler,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    "GET"
  >;
  post: ProcedureNextRouteMethod<
    TDefinition,
    TContext,
    TOutput,
    THandler,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    "POST"
  >;
  put: ProcedureNextRouteMethod<
    TDefinition,
    TContext,
    TOutput,
    THandler,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    "PUT"
  >;
  patch: ProcedureNextRouteMethod<
    TDefinition,
    TContext,
    TOutput,
    THandler,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    "PATCH"
  >;
  delete: ProcedureNextRouteMethod<
    TDefinition,
    TContext,
    TOutput,
    THandler,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    "DELETE"
  >;
  head: ProcedureNextRouteMethod<
    TDefinition,
    TContext,
    TOutput,
    THandler,
    TDefaults,
    TErrorCatalog,
    TMiddlewareTerminalResult,
    "HEAD"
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
    ? keyof ProcedureRouteTerminalMethods<
        EmptyProcedureDefinition,
        Record<never, never>,
        unknown,
        ProcedureHandler,
        undefined,
        DefaultRpcErrorCatalog,
        never
      >
    : HasProcedureRoute<TDefinition> extends true
      ? HasProcedureBodyInput<TDefinition> extends true
        ? "get" | "head"
        : never
      : keyof ProcedureRouteTerminalMethods<
          EmptyProcedureDefinition,
          Record<never, never>,
          unknown,
          ProcedureHandler,
          undefined,
          DefaultRpcErrorCatalog,
          never
        >;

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
  | (HasProcedureInputContractTarget<TDefinition, "params"> extends true ? "params" : never)
  | (HasProcedureInputContractTarget<TDefinition, "query"> extends true ? "query" : never)
  | (HasProcedureInputContractTarget<TDefinition, "headers"> extends true ? "headers" : never)
  | (HasProcedureInputContractTarget<TDefinition, "cookies"> extends true ? "cookies" : never)
  | (HasProcedureInputContractTarget<TDefinition, "json"> extends true
      ? "json" | "formData"
      : never)
  | (HasProcedureInputContractTarget<TDefinition, "formData"> extends true
      ? "json" | "formData"
      : never);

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

interface ProcedureBuilderMethods<
  TDefinition extends ProcedureDefinition = EmptyProcedureDefinition,
  TContext extends object = Record<never, never>,
  TDefaults = undefined,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TMiddlewareTerminalResult = never,
  THasMiddleware extends boolean = false,
  TAllowPresetMethods extends boolean = true,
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

  /** Validates dynamic route params before middleware and handlers run. */
  params<
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: BoundRouteParamsSchemaArg<TDefinition, TSchema>,
    options?: BuilderInputOptions<
      TDefaults,
      "params",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "params",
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
  >;

  /** Validates URL query/search params before middleware and handlers run. */
  query<
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: TSchema,
    options?: BuilderInputOptions<
      TDefaults,
      "query",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "query",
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
  >;

  /** Validates a JSON request body. Not available for `GET`, `HEAD`, or page procedures. */
  json<
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: BodyContractSchemaArg<TDefinition, "json", TSchema>,
    options?: BuilderInputOptions<
      TDefaults,
      "json",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "json",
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
  >;

  /** Validates a multipart or urlencoded `FormData` body. */
  formData<
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: BodyContractSchemaArg<TDefinition, "formData", TSchema>,
    options?: BuilderInputOptions<
      TDefaults,
      "formData",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "formData",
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
  >;

  /** Validates selected request headers. */
  headers<
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: TSchema,
    options?: BuilderInputOptions<
      TDefaults,
      "headers",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "headers",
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
  >;

  /** Validates request cookies parsed from the `Cookie` header. */
  cookies<
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: TSchema,
    options?: BuilderInputOptions<
      TDefaults,
      "cookies",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "cookies",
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

  const withInputContract = <
    TTarget extends ProcedureInputTarget,
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    target: TTarget,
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
    return createProcedureBuilder(
      withProcedureStep(
        withProcedureInputContract(
          definition,
          target,
          schema,
          isPageInputOptions(defaults, options) ? undefined : options,
          isPageInputOptions(defaults, options) ? options : undefined,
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

  const withParams = <
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: BoundRouteParamsSchemaArg<TDefinition, TSchema>,
    options?: BuilderInputOptions<
      TDefaults,
      "params",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "params",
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
    return withInputContract("params", schema as TSchema, options);
  };

  const withQuery = <
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: TSchema,
    options?: BuilderInputOptions<
      TDefaults,
      "query",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "query",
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
    return withInputContract("query", schema as TSchema, options);
  };

  const withJson = <
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: BodyContractSchemaArg<TDefinition, "json", TSchema>,
    options?: BuilderInputOptions<
      TDefaults,
      "json",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "json",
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
    return withInputContract("json", schema as TSchema, options);
  };

  const withFormData = <
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: BodyContractSchemaArg<TDefinition, "formData", TSchema>,
    options?: BuilderInputOptions<
      TDefaults,
      "formData",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "formData",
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
    return withInputContract("formData", schema as TSchema, options);
  };

  const withHeaders = <
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: TSchema,
    options?: BuilderInputOptions<
      TDefaults,
      "headers",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "headers",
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
    return withInputContract("headers", schema as TSchema, options);
  };

  const withCookies = <
    TSchema extends StandardSchemaV1,
    TOnValidationErrorResult extends BuilderInputValidationErrorResult<TDefaults> =
      NoValidationErrorHook,
  >(
    schema: TSchema,
    options?: BuilderInputOptions<
      TDefaults,
      "cookies",
      InferSchemaInput<TSchema>,
      TOnValidationErrorResult,
      TErrorCatalog
    >,
  ): ProcedureBuilder<
    ExtendProcedureInputDefinition<
      TDefinition,
      "cookies",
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
    return withInputContract("cookies", schema as TSchema, options);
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

  const resolveRouteDefaults = (options: unknown) => {
    if (!defaults || typeof defaults !== "object") {
      return options;
    }

    const hasOptionOnError =
      options !== null && typeof options === "object" && "onError" in options;
    const hasOptionOnValidationError =
      options !== null && typeof options === "object" && "onValidationError" in options;

    if ("route" in defaults && defaults.route) {
      const routeDefaults = defaults as ProcedureSharedDefaults;

      return {
        ...(options as object),
        onError: hasOptionOnError
          ? (options as { onError: ProcedureOnError }).onError
          : routeDefaults.route?.onError,
        onValidationError: hasOptionOnValidationError
          ? (options as { onValidationError: ProcedureValidationErrorHandler }).onValidationError
          : routeDefaults.route?.onValidationError,
      };
    }

    return options;
  };

  const resolvePageDefaults = (options: unknown) => {
    if (
      !defaults ||
      typeof defaults !== "object" ||
      !("page" in defaults) ||
      !(defaults as ProcedureSharedDefaults).page
    ) {
      return options;
    }

    const pageDefaults = defaults as ProcedureSharedDefaults;
    const hasOptionOnValidationError =
      options && typeof options === "object" && "onValidationError" in options;

    return {
      ...(options as object),
      onError:
        options && typeof options === "object" && "onError" in options
          ? (options as { onError: ProcedurePageOnError }).onError
          : pageDefaults.page?.onError,
      onValidationError: hasOptionOnValidationError
        ? (options as { onValidationError: ProcedurePageOnValidationError }).onValidationError
        : pageDefaults.page?.onValidationError,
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
        resolvePageDefaults(options ?? {}) as never,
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
    params: withParams,
    query: withQuery,
    json: withJson,
    formData: withFormData,
    headers: withHeaders,
    cookies: withCookies,
    output: withOutput,
    use: withMiddleware,
    page: createPageTerminal(),
    handle: (...args) => {
      const handledProcedure = {
        definition,
        errorCatalog: resolvedErrorCatalog,
        middlewares,
        handler: args[0],
        middlewareTerminalResult: undefined as TMiddlewareTerminalResult,
        get: ((options: unknown) =>
          adaptProcedureToNextRoute(
            handledProcedure as never,
            resolveRouteDefaults({ ...(options as object), method: "GET" }) as never,
          )) as unknown as ProcedureNextRouteMethod<
          TDefinition,
          TContext,
          ExtractProcedureOutput<TDefinition>,
          (typeof args)[0],
          TDefaults,
          TErrorCatalog,
          TMiddlewareTerminalResult,
          "GET"
        >,
        post: ((options: unknown) =>
          adaptProcedureToNextRoute(
            handledProcedure as never,
            resolveRouteDefaults({ ...(options as object), method: "POST" }) as never,
          )) as unknown as ProcedureNextRouteMethod<
          TDefinition,
          TContext,
          ExtractProcedureOutput<TDefinition>,
          (typeof args)[0],
          TDefaults,
          TErrorCatalog,
          TMiddlewareTerminalResult,
          "POST"
        >,
        put: ((options: unknown) =>
          adaptProcedureToNextRoute(
            handledProcedure as never,
            resolveRouteDefaults({ ...(options as object), method: "PUT" }) as never,
          )) as unknown as ProcedureNextRouteMethod<
          TDefinition,
          TContext,
          ExtractProcedureOutput<TDefinition>,
          (typeof args)[0],
          TDefaults,
          TErrorCatalog,
          TMiddlewareTerminalResult,
          "PUT"
        >,
        patch: ((options: unknown) =>
          adaptProcedureToNextRoute(
            handledProcedure as never,
            resolveRouteDefaults({ ...(options as object), method: "PATCH" }) as never,
          )) as unknown as ProcedureNextRouteMethod<
          TDefinition,
          TContext,
          ExtractProcedureOutput<TDefinition>,
          (typeof args)[0],
          TDefaults,
          TErrorCatalog,
          TMiddlewareTerminalResult,
          "PATCH"
        >,
        delete: ((options: unknown) =>
          adaptProcedureToNextRoute(
            handledProcedure as never,
            resolveRouteDefaults({ ...(options as object), method: "DELETE" }) as never,
          )) as unknown as ProcedureNextRouteMethod<
          TDefinition,
          TContext,
          ExtractProcedureOutput<TDefinition>,
          (typeof args)[0],
          TDefaults,
          TErrorCatalog,
          TMiddlewareTerminalResult,
          "DELETE"
        >,
        head: ((options: unknown) =>
          adaptProcedureToNextRoute(
            handledProcedure as never,
            resolveRouteDefaults({ ...(options as object), method: "HEAD" }) as never,
          )) as unknown as ProcedureNextRouteMethod<
          TDefinition,
          TContext,
          ExtractProcedureOutput<TDefinition>,
          (typeof args)[0],
          TDefaults,
          TErrorCatalog,
          TMiddlewareTerminalResult,
          "HEAD"
        >,
        page: ((render: unknown, options: unknown) =>
          adaptProcedureToNextPage(
            handledProcedure as never,
            render as never,
            resolvePageDefaults(options ?? {}) as never,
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

void _defaults;
void _errors;

/** Bare procedure builder for route-local composition without shared presets. */
export const procedure = bareProcedure as BareProcedureBuilder;
