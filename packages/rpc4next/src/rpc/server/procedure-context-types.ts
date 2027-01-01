import type { ProcedureResult } from "./procedure";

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
export type MergeProcedureMiddlewareContext<TContext extends object, TMiddleware> = [
  TMiddleware,
] extends [(...args: never[]) => infer TResult]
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
