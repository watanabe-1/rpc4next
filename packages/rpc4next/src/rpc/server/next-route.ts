import { unstable_rethrow } from "next/navigation";
import type { NextRequest, NextResponse } from "next/server";
import type { HttpMethod } from "rpc4next-shared";

import type { ContentType } from "../lib/content-type-types";
import type { HttpStatusCode, SuccessfulHttpStatusCode } from "../lib/http-status-code-types";
import type { JsonParsed } from "../lib/json-types";
import { searchParamsToObject } from "../lib/search-params";
import type { DefaultRpcErrorCatalog, RpcErrorCatalog, RpcErrorStatus } from "./error";
import type { ProcedureOnError, ProcedureOnErrorResult } from "./on-error";
import type { ProcedureMiddleware, ProcedureMiddlewareResult, ProcedureResult } from "./procedure";
import { attachProcedureDefinition } from "./procedure-definition";
import {
  getProcedureSteps,
  isProcedureResult,
  normalizeProcedureResult,
  withProcedureMethod,
} from "./procedure-internals";
import type {
  MergeProcedureDefinition,
  ProcedureDefinition,
  ProcedureInputContract,
  ProcedureInputTarget,
  ProcedureValidationErrorHandler,
  ProcedureValidationErrorHandlerResult,
  ProcedureValidationErrorResponseMap,
  WithProcedureDefinition,
} from "./procedure-types";
import {
  createResponseHelpers,
  createRouteContext,
  getResponseHelperMetadata,
} from "./route-context";
import {
  isStandardSchemaV1,
  type StandardSchemaV1,
  type StandardSchemaV1Issue,
} from "./standard-schema";
import type { Params, Query, ResponseHelpers, TypedBodyResponse, TypedNextResponse } from "./types";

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

const getStandardSchemaMessage = (issues: readonly StandardSchemaV1Issue[]) => {
  return issues[0]?.message ?? "Validation failed.";
};

const isValidationTerminalResult = (
  value: ProcedureValidationErrorHandlerResult,
): value is Response | NextResponse | ProcedureResult => {
  return value instanceof Response || isProcedureResult(value);
};

const formDataToObject = (formData: FormData) => {
  const normalized: Record<string, FormDataEntryValue | FormDataEntryValue[]> = Object.create(null);

  for (const [key, value] of formData.entries()) {
    const existing = normalized[key];

    if (existing === undefined) {
      normalized[key] = value;
      continue;
    }

    if (Array.isArray(existing)) {
      existing.push(value);
    } else {
      normalized[key] = [existing, value];
    }
  }

  return normalized;
};

const entriesToNullPrototypeObject = <TValue>(
  entries: Iterable<readonly [string, TValue]>,
): Record<string, TValue> => {
  const result: Record<string, TValue> = Object.create(null);

  for (const [key, value] of entries) {
    result[key] = value;
  }

  return result;
};

const getContractValue = async (
  request: NextRequest,
  segmentData: { params: Promise<Params> },
  target: ProcedureInputTarget,
) => {
  if (target === "params") {
    return {
      ok: true as const,
      value: await segmentData.params,
    };
  }

  if (target === "query") {
    return {
      ok: true as const,
      value: searchParamsToObject(request.nextUrl.searchParams),
    };
  }

  if (target === "json") {
    try {
      return {
        ok: true as const,
        value: await request.json(),
      };
    } catch (error) {
      void error;

      return {
        ok: false as const,
        message: "Invalid JSON body.",
      };
    }
  }

  if (target === "formData") {
    try {
      return {
        ok: true as const,
        value: formDataToObject(await request.formData()),
      };
    } catch (error) {
      void error;

      return {
        ok: false as const,
        message: "Invalid form-data body.",
      };
    }
  }

  if (target === "headers") {
    return {
      ok: true as const,
      value: entriesToNullPrototypeObject(request.headers.entries()),
    };
  }

  return {
    ok: true as const,
    value: entriesToNullPrototypeObject(
      request.cookies.getAll().map((cookie) => [cookie.name, cookie.value] as const),
    ),
  };
};

type ProcedureTypeCarrier = {
  definition: ProcedureDefinition;
  errorCatalog?: RpcErrorCatalog;
  middlewares: readonly ProcedureMiddleware[];
  handler: (...args: never[]) => unknown;
  middlewareTerminalResult: unknown;
};

type ProcedureRouteExecutionContext<
  TOutput = unknown,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
> = {
  request: NextRequest;
  params: unknown;
  query: Query | undefined;
  json: unknown;
  formData: unknown;
  headers: Record<string, string> | undefined;
  cookies: Record<string, string> | undefined;
  response: ResponseHelpers<TOutput, TErrorCatalog>;
  ctx: Record<string, unknown>;
};

type InferProcedureDefinition<TProcedure extends ProcedureTypeCarrier> = TProcedure extends {
  definition: infer TDefinition extends ProcedureDefinition;
}
  ? TDefinition
  : ProcedureDefinition;

type ProcedureIsRouteBound<TProcedure extends ProcedureTypeCarrier> =
  InferProcedureDefinition<TProcedure> extends {
    route: infer TRoute;
  }
    ? Exclude<TRoute, undefined> extends never
      ? false
      : true
    : false;

type ProcedureHasJsonContract<TProcedure extends ProcedureTypeCarrier> =
  InferProcedureDefinition<TProcedure> extends {
    input: ProcedureInputContract<infer TValidationSchema>;
  }
    ? "json" extends keyof TValidationSchema["input"]
      ? true
      : false
    : false;

type ProcedureHasFormDataContract<TProcedure extends ProcedureTypeCarrier> =
  InferProcedureDefinition<TProcedure> extends {
    input: ProcedureInputContract<infer TValidationSchema>;
  }
    ? "formData" extends keyof TValidationSchema["input"]
      ? true
      : false
    : false;

type NextRouteMethodConstraint<
  TProcedure extends ProcedureTypeCarrier,
  TMethod extends HttpMethod | undefined,
> =
  ProcedureIsRouteBound<TProcedure> extends false
    ? {
        __error__: "Route method terminals only accept procedures that were bound with forRoute(routeContract).";
      }
    : TMethod extends "GET" | "HEAD"
      ? ProcedureHasJsonContract<TProcedure> extends true
        ? {
            __error__: "JSON input contracts are not supported for GET or HEAD procedures.";
          }
        : ProcedureHasFormDataContract<TProcedure> extends true
          ? {
              __error__: "FormData input contracts are not supported for GET or HEAD procedures.";
            }
          : unknown
      : unknown;

type InferProcedureErrorCatalog<TProcedure extends ProcedureTypeCarrier> = TProcedure extends {
  errorCatalog: infer TErrorCatalog extends RpcErrorCatalog;
}
  ? TErrorCatalog
  : DefaultRpcErrorCatalog;

type ProcedureErrorResponse<
  TCode extends "BAD_REQUEST" | "INTERNAL_SERVER_ERROR",
  TErrorCatalog extends RpcErrorCatalog,
> = TCode extends "BAD_REQUEST"
  ? TypedNextResponse<
      {
        error: {
          code: "BAD_REQUEST";
          message: string;
        };
      },
      RpcErrorStatus<TCode, TErrorCatalog>,
      "application/json"
    >
  : TypedNextResponse<
      {
        error: {
          code: "INTERNAL_SERVER_ERROR";
          message: string;
        };
      },
      RpcErrorStatus<TCode, TErrorCatalog>,
      "application/json"
    >;

type InferProcedureValidationErrorResponse<TProcedure extends ProcedureTypeCarrier> =
  InferProcedureDefinition<TProcedure> extends {
    input: ProcedureInputContract<infer TValidationSchema, infer TValidationErrorResponses>;
  }
    ? keyof TValidationSchema["input"] extends never
      ? never
      : | ProcedureErrorResponse<"BAD_REQUEST", InferProcedureErrorCatalog<TProcedure>>
        | InferProcedureCustomValidationErrorResponse<TValidationErrorResponses>
    : never;

type InferProcedureCustomValidationErrorResponse<TValidationErrorResponses> =
  TValidationErrorResponses extends ProcedureValidationErrorResponseMap
    ? NormalizeProcedureHandlerResult<
        Exclude<TValidationErrorResponses[keyof TValidationErrorResponses], undefined>
      >
    : never;

type InferProcedureOutputValidationErrorResponse<
  TProcedure extends ProcedureTypeCarrier,
  TValidateOutput extends boolean,
> = TValidateOutput extends boolean
  ? InferProcedureDefinition<TProcedure> extends {
      output: ProcedureDefinition["output"];
    }
    ? ProcedureErrorResponse<"INTERNAL_SERVER_ERROR", InferProcedureErrorCatalog<TProcedure>>
    : never
  : never;

type InferProcedureSharedValidationErrorResponse<TOnValidationError> =
  TOnValidationError extends AnyProcedureValidationErrorHandler
    ? NormalizeProcedureHandlerResult<Exclude<Awaited<ReturnType<TOnValidationError>>, undefined>>
    : never;

type InferProcedureHandlerResult<TProcedure extends ProcedureTypeCarrier> = TProcedure extends {
  handler: (...args: never[]) => infer TResult;
}
  ? Awaited<TResult>
  : never;

type InferProcedureMiddlewareTerminalResult<TProcedure extends ProcedureTypeCarrier> =
  TProcedure extends {
    middlewareTerminalResult: infer TResult;
  }
    ? TResult
    : never;

type InferProcedureHandler<TProcedure extends ProcedureTypeCarrier> = TProcedure extends {
  handler: infer THandler;
}
  ? THandler
  : never;

type InferProcedureHandlerContext<TProcedure extends ProcedureTypeCarrier> =
  InferProcedureHandler<TProcedure> extends (context: infer TContext) => unknown ? TContext : never;

type InferProcedureDeclaredOutput<TProcedure extends ProcedureTypeCarrier> =
  InferProcedureDefinition<TProcedure>["output"] extends {
    input?: infer TResponse;
  }
    ? TResponse
    : unknown;

type IsNever<T> = [T] extends [never] ? true : false;

type ResolveStatus<TStatus, TDefault extends HttpStatusCode> = TStatus extends HttpStatusCode
  ? TStatus
  : TDefault;

type NormalizeProcedureBodyResponse<TBody, TStatus extends HttpStatusCode> = [TBody] extends [
  undefined,
]
  ? TypedNextResponse<undefined, TStatus, ContentType>
  : TBody extends string
    ? TypedNextResponse<TBody, TStatus, "text/plain">
    : TypedNextResponse<JsonParsed<TBody>, TStatus, "application/json">;

type NormalizeProcedureHandlerResult<TResult> = TResult extends Response | NextResponse
  ? TResult
  : TResult extends {
        redirect: string;
        status?: infer TStatus;
      }
    ? TypedNextResponse<undefined, ResolveStatus<TStatus, 307>, "">
    : TResult extends {
          body: infer TBody;
          status?: infer TStatus;
        }
      ? NormalizeProcedureBodyResponse<TBody, ResolveStatus<TStatus, 200>>
      : TResult extends {
            status?: infer TStatus;
          }
        ? TypedNextResponse<undefined, ResolveStatus<TStatus, 200>, ContentType>
        : TypedNextResponse<unknown, HttpStatusCode, ContentType>;

type NormalizeProcedureObjectOutputResult<
  TResult extends object,
  TProcedure extends ProcedureTypeCarrier,
  TStatus extends HttpStatusCode,
> = TStatus extends SuccessfulHttpStatusCode
  ? InferProcedureDefinition<TProcedure> extends {
      output: { response?: infer TOutput };
    }
    ? NormalizeProcedureBodyResponse<TOutput, TStatus>
    : NormalizeProcedureHandlerResult<TResult>
  : NormalizeProcedureHandlerResult<Omit<TResult, "status"> & { status: TStatus }>;

type NormalizeProcedureOutputResult<TResult, TProcedure extends ProcedureTypeCarrier> =
  TResult extends TypedBodyResponse<unknown, infer TStatus, infer TContentType>
    ? TStatus extends SuccessfulHttpStatusCode
      ? InferProcedureDefinition<TProcedure> extends {
          output: { response?: infer TOutput };
        }
        ? TypedBodyResponse<TOutput, TStatus, TContentType>
        : TResult
      : TResult
    : TResult extends TypedNextResponse<unknown, infer TStatus, infer TContentType>
      ? TStatus extends SuccessfulHttpStatusCode
        ? InferProcedureDefinition<TProcedure> extends {
            output: { response?: infer TOutput };
          }
          ? TypedNextResponse<
              TContentType extends "application/json" ? JsonParsed<TOutput> : TOutput,
              TStatus,
              TContentType
            >
          : TResult
        : TResult
      : TResult extends Response | NextResponse
        ? TResult
        : TResult extends { redirect: string }
          ? NormalizeProcedureHandlerResult<TResult>
          : TResult extends object
            ? NormalizeProcedureObjectOutputResult<
                TResult,
                TProcedure,
                TResult extends { status?: infer TStatus } ? ResolveStatus<TStatus, 200> : 200
              >
            : NormalizeProcedureHandlerResult<TResult>;

type InferProcedureOnErrorResponse<TOnError extends AnyProcedureOnError> =
  NormalizeProcedureHandlerResult<Awaited<ReturnType<TOnError>>>;

type NextRouteResponse<
  TProcedure extends ProcedureTypeCarrier,
  TValidateOutput extends boolean = true,
  TOnError extends AnyProcedureOnError = ProcedureOnError<
    ProcedureOnErrorResult,
    InferProcedureErrorCatalog<TProcedure>
  >,
  TOnValidationError extends AnyProcedureValidationErrorHandler | undefined = undefined,
> =
  IsNever<InferProcedureHandlerResult<TProcedure>> extends true
    ? | TypedNextResponse<unknown, HttpStatusCode, ContentType>
      | NormalizeProcedureOutputResult<
          InferProcedureMiddlewareTerminalResult<TProcedure>,
          TProcedure
        >
      | InferProcedureOnErrorResponse<TOnError>
      | InferProcedureValidationErrorResponse<TProcedure>
      | InferProcedureSharedValidationErrorResponse<TOnValidationError>
      | InferProcedureOutputValidationErrorResponse<TProcedure, TValidateOutput>
    : | NormalizeProcedureOutputResult<InferProcedureHandlerResult<TProcedure>, TProcedure>
      | NormalizeProcedureOutputResult<
          InferProcedureMiddlewareTerminalResult<TProcedure>,
          TProcedure
        >
      | InferProcedureOnErrorResponse<TOnError>
      | InferProcedureValidationErrorResponse<TProcedure>
      | InferProcedureSharedValidationErrorResponse<TOnValidationError>
      | InferProcedureOutputValidationErrorResponse<TProcedure, TValidateOutput>;

export type NextRouteHandler<
  TProcedure extends ProcedureTypeCarrier = ProcedureTypeCarrier,
  TMethod extends HttpMethod | undefined = undefined,
  TValidateOutput extends boolean = true,
  TOnError extends AnyProcedureOnError = ProcedureOnError<
    ProcedureOnErrorResult,
    InferProcedureErrorCatalog<TProcedure>
  >,
  TOnValidationError extends AnyProcedureValidationErrorHandler | undefined = undefined,
> = WithProcedureDefinition<
  (
    request: NextRequest,
    segmentData: { params: Promise<Params> },
  ) => Promise<NextRouteResponse<TProcedure, TValidateOutput, TOnError, TOnValidationError>>,
  TMethod extends HttpMethod
    ? MergeProcedureDefinition<InferProcedureDefinition<TProcedure>, { method: TMethod }>
    : InferProcedureDefinition<TProcedure>
>;

export interface NextRouteOptions<
  TMethod extends HttpMethod = HttpMethod,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
  TOnError extends AnyProcedureOnError<TErrorCatalog> = ProcedureOnError<
    ProcedureOnErrorResult,
    TErrorCatalog
  >,
  TOnValidationError extends AnyProcedureValidationErrorHandler<TErrorCatalog> | undefined =
    undefined,
> {
  method: TMethod;
  onError: TOnError;
  onValidationError?: TOnValidationError;
}

export type NextRouteProcedureOptions<
  TProcedure extends ProcedureTypeCarrier,
  TMethod extends HttpMethod | undefined = undefined,
  _TValidateOutput extends boolean = true,
  TOnError extends AnyProcedureOnError = ProcedureOnError<
    ProcedureOnErrorResult,
    InferProcedureErrorCatalog<TProcedure>
  >,
  TOnValidationError extends AnyProcedureValidationErrorHandler | undefined = undefined,
> = NextRouteOptions<
  Exclude<TMethod, undefined>,
  InferProcedureErrorCatalog<TProcedure>,
  TOnError,
  TOnValidationError
> &
  NextRouteMethodConstraint<TProcedure, TMethod>;

export type NextRouteExports<
  TProcedure extends ProcedureTypeCarrier = ProcedureTypeCarrier,
  TMethod extends HttpMethod = HttpMethod,
  TValidateOutput extends boolean = true,
  TOnError extends AnyProcedureOnError = ProcedureOnError<
    ProcedureOnErrorResult,
    InferProcedureErrorCatalog<TProcedure>
  >,
  TOnValidationError extends AnyProcedureValidationErrorHandler | undefined = undefined,
> = {
  [TKey in TMethod]: NextRouteHandler<
    TProcedure,
    TKey,
    TValidateOutput,
    TOnError,
    TOnValidationError
  >;
};

const parseOutputWithSchema = async (schema: StandardSchemaV1, value: unknown) => {
  const result = await schema["~standard"].validate(value);

  if (result.issues) {
    throw new Error("Procedure output validation failed.");
  }

  return result.value;
};

const isSuccessfulStatus = (status: HttpStatusCode | undefined) => {
  return status === undefined || (status >= 200 && status < 300);
};

const getHttpStatusCode = (status: number): HttpStatusCode | undefined => {
  return Number.isInteger(status) && status >= 100 && status <= 599
    ? (status as HttpStatusCode)
    : undefined;
};

const shouldValidateProcedureOutput = (
  result: Response | NextResponse | ProcedureResult | undefined,
): result is ProcedureResult => {
  if (!result || result instanceof Response) {
    return false;
  }

  if (result.redirect) {
    return false;
  }

  return isSuccessfulStatus(result.status);
};

const getProcedureOutputValidationValue = (
  result: Response | NextResponse | ProcedureResult | undefined,
) => {
  if (shouldValidateProcedureOutput(result)) {
    return { value: result.body };
  }

  if (!(result instanceof Response)) {
    return undefined;
  }

  const helperMetadata = getResponseHelperMetadata(result);

  if (!isSuccessfulStatus(getHttpStatusCode(result.status))) {
    return undefined;
  }

  if (!helperMetadata) {
    throw new Error("Cannot validate a raw successful Response. Use a response helper instead.");
  }

  return helperMetadata.kind === "redirect" ? undefined : { value: helperMetadata.payload };
};

const isBodyInitLike = (value: unknown): value is BodyInit | null => {
  return (
    value === null ||
    typeof value === "string" ||
    value instanceof Blob ||
    value instanceof FormData ||
    value instanceof URLSearchParams ||
    value instanceof ReadableStream ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value)
  );
};

const getParsedOutputReflectionError = (helper: "body" | "text") => {
  return new Error(
    `Procedure output validation produced a value that cannot be reflected by response.${helper}(...).`,
  );
};

const applyParsedProcedureOutput = (
  routeContext: ReturnType<typeof createRouteContext>,
  result: Response | NextResponse | ProcedureResult | undefined,
  parsedValue: unknown,
) => {
  if (shouldValidateProcedureOutput(result)) {
    const headers = result.headers === undefined ? undefined : new Headers(result.headers);
    headers?.delete("content-length");

    return {
      ...result,
      headers,
      body: parsedValue,
    } satisfies ProcedureResult;
  }

  if (!(result instanceof Response)) {
    return result;
  }

  const helperMetadata = getResponseHelperMetadata(result);
  const status = getHttpStatusCode(result.status);

  if (!helperMetadata || helperMetadata.kind === "redirect" || !isSuccessfulStatus(status)) {
    return result;
  }

  const headers = new Headers(result.headers);
  headers.delete("content-length");
  const init = {
    headersInit: headers,
    status,
    statusText: result.statusText,
  };

  if (helperMetadata.kind === "json") {
    return routeContext.json(parsedValue, init);
  }

  if (helperMetadata.kind === "text") {
    if (typeof parsedValue !== "string") {
      throw getParsedOutputReflectionError("text");
    }

    return routeContext.text(parsedValue, init);
  }

  if (!isBodyInitLike(parsedValue)) {
    throw getParsedOutputReflectionError("body");
  }

  return routeContext.body(parsedValue, init);
};

const validateProcedureInputs = async (
  request: NextRequest,
  segmentData: { params: Promise<Params> },
  response: ResponseHelpers<unknown, RpcErrorCatalog>,
  procedureDefinition: ProcedureDefinition,
  sharedOnValidationError: AnyProcedureValidationErrorHandler | undefined,
) => {
  const contracts = procedureDefinition.input?.contracts ?? {};
  const inputOptions = procedureDefinition.input?.options ?? {};

  if (contracts.json && contracts.formData) {
    throw new Error(
      "Procedure body contracts are mutually exclusive; use either .json(schema) or .formData(schema), not both.",
    );
  }

  const parseContract = async <TTarget extends ProcedureInputTarget>(
    target: TTarget,
    schema: StandardSchemaV1 | undefined,
  ) => {
    if (!schema) {
      return {
        ok: true as const,
        value: undefined,
      };
    }

    const contractValue = await getContractValue(request, segmentData, target);
    if (!contractValue.ok) {
      const hookResult = await (
        inputOptions[target]?.onValidationError ?? sharedOnValidationError
      )?.({
        kind: "parse",
        target: target as "json" | "formData",
        request,
        response,
      });

      return {
        ok: false as const,
        response: isValidationTerminalResult(hookResult)
          ? hookResult
          : response.error("BAD_REQUEST", { message: contractValue.message }),
      };
    }

    const rawValue = contractValue.value;
    const result = await schema["~standard"].validate(rawValue);

    if (!result.issues) {
      return {
        ok: true as const,
        value: result.value,
      };
    }

    const hookResult = await (inputOptions[target]?.onValidationError ?? sharedOnValidationError)?.(
      {
        kind: "validation",
        target,
        value: rawValue,
        issues: result.issues,
        request,
        response,
      },
    );

    if (isValidationTerminalResult(hookResult)) {
      return {
        ok: false as const,
        response: hookResult,
      };
    }

    return {
      ok: false as const,
      response: response.error("BAD_REQUEST", {
        message: getStandardSchemaMessage(result.issues),
      }),
    };
  };

  const paramsResult = await parseContract("params", contracts.params);
  if (!paramsResult.ok) {
    return paramsResult;
  }

  const queryResult = await parseContract("query", contracts.query);
  if (!queryResult.ok) {
    return queryResult;
  }

  const jsonResult =
    request.method === "GET" || request.method === "HEAD"
      ? contracts.json
        ? (() => {
            return {
              ok: false as const,
              response: response.error("BAD_REQUEST", {
                message: "JSON input contracts are not supported for GET or HEAD requests.",
              }),
            };
          })()
        : {
            ok: true as const,
            value: undefined,
          }
      : await parseContract("json", contracts.json);
  if (!jsonResult.ok) {
    return jsonResult;
  }

  const formDataResult =
    request.method === "GET" || request.method === "HEAD"
      ? contracts.formData
        ? (() => {
            return {
              ok: false as const,
              response: response.error("BAD_REQUEST", {
                message: "FormData input contracts are not supported for GET or HEAD requests.",
              }),
            };
          })()
        : {
            ok: true as const,
            value: undefined,
          }
      : await parseContract("formData", contracts.formData);
  if (!formDataResult.ok) {
    return formDataResult;
  }

  const headersResult = await parseContract("headers", contracts.headers);
  if (!headersResult.ok) {
    return headersResult;
  }

  const cookiesResult = await parseContract("cookies", contracts.cookies);
  if (!cookiesResult.ok) {
    return cookiesResult;
  }

  return {
    ok: true as const,
    values: {
      params: paramsResult.value,
      query: queryResult.value,
      json: jsonResult.value,
      formData: formDataResult.value,
      headers: headersResult.value,
      cookies: cookiesResult.value,
    },
  };
};

export const createNextRoute = <
  TProcedure extends ProcedureTypeCarrier,
  TMethod extends HttpMethod = HttpMethod,
  TValidateOutput extends boolean = true,
  TOnError extends AnyProcedureOnError<InferProcedureErrorCatalog<TProcedure>> = ProcedureOnError<
    ProcedureOnErrorResult,
    InferProcedureErrorCatalog<TProcedure>
  >,
  TOnValidationError extends
    | AnyProcedureValidationErrorHandler<InferProcedureErrorCatalog<TProcedure>>
    | undefined = undefined,
>(
  procedure: TProcedure,
  options: NextRouteProcedureOptions<
    TProcedure,
    TMethod,
    TValidateOutput,
    TOnError,
    TOnValidationError
  >,
): NextRouteExports<TProcedure, TMethod, TValidateOutput, TOnError, TOnValidationError> => {
  const handler = procedure.handler as (
    context: InferProcedureHandlerContext<TProcedure>,
  ) =>
    | Response
    | NextResponse
    | ProcedureResult
    | Promise<Response | NextResponse | ProcedureResult>;
  const outputSchema = procedure.definition.output?.schema;
  const pipelineSteps = [
    ...(procedure.middlewares as unknown as readonly ((
      context: ProcedureRouteExecutionContext<
        InferProcedureDeclaredOutput<TProcedure>,
        InferProcedureErrorCatalog<TProcedure>
      >,
    ) => ProcedureMiddlewareResult | Promise<ProcedureMiddlewareResult>)[]),
  ] as const;

  if (procedure.definition.output !== undefined && !isStandardSchemaV1(outputSchema)) {
    throw new Error("Procedure output contracts must implement Standard Schema V1 when declared.");
  }

  const inputContracts = procedure.definition.input?.contracts ?? {};
  if (inputContracts.json && inputContracts.formData) {
    throw new Error(
      "Procedure body contracts are mutually exclusive; use either .json(schema) or .formData(schema), not both.",
    );
  }
  if (Object.values(inputContracts).some((contract) => !isStandardSchemaV1(contract))) {
    throw new Error("Procedure input contracts must implement Standard Schema V1.");
  }

  const routeHandler = async (
    request: NextRequest,
    segmentData: { params: Promise<Params> },
  ): Promise<NextRouteResponse<TProcedure, TValidateOutput, TOnError, TOnValidationError>> => {
    const routeContext = createRouteContext(request, segmentData);
    const errorCatalog = procedure.errorCatalog as InferProcedureErrorCatalog<TProcedure>;
    const response = createResponseHelpers<
      InferProcedureDeclaredOutput<TProcedure>,
      InferProcedureErrorCatalog<TProcedure>
    >(errorCatalog);

    try {
      const executionContext: ProcedureRouteExecutionContext<
        InferProcedureDeclaredOutput<TProcedure>,
        InferProcedureErrorCatalog<TProcedure>
      > = {
        request,
        params: undefined,
        query: undefined,
        json: undefined,
        formData: undefined,
        headers: undefined,
        cookies: undefined,
        response,
        ctx: {} as Record<string, unknown>,
      };

      const steps = getProcedureSteps(procedure.definition, pipelineSteps.length);
      let terminal: Response | NextResponse | ProcedureResult | undefined;
      for (const step of steps) {
        if ("target" in step) {
          const input = procedure.definition.input;
          const inputResult = await validateProcedureInputs(
            request,
            segmentData,
            response as unknown as ResponseHelpers<unknown, RpcErrorCatalog>,
            {
              ...procedure.definition,
              input: {
                ...input,
                contracts: { [step.target]: input?.contracts?.[step.target] },
              },
            },
            options.onValidationError,
          );
          if (!inputResult.ok) {
            return normalizeProcedureResult(
              routeContext,
              inputResult.response,
            ) as NextRouteResponse<TProcedure, TValidateOutput, TOnError, TOnValidationError>;
          }
          Object.assign(executionContext, {
            [step.target]: inputResult.values[step.target],
          });
        } else {
          const value = await pipelineSteps[step.middleware]?.(executionContext);
          if (value instanceof Response || isProcedureResult(value)) {
            terminal = value;
            break;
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
        terminal ?? (await handler(executionContext as InferProcedureHandlerContext<TProcedure>));

      const outputValidationValue =
        outputSchema !== undefined
          ? getProcedureOutputValidationValue(result as Response | NextResponse | ProcedureResult)
          : undefined;

      let normalizedResult = result as Response | NextResponse | ProcedureResult;

      if (outputValidationValue !== undefined) {
        const parsedOutput = await parseOutputWithSchema(
          outputSchema as StandardSchemaV1,
          outputValidationValue.value,
        );

        normalizedResult =
          applyParsedProcedureOutput(routeContext, normalizedResult, parsedOutput) ??
          normalizedResult;
      }

      return normalizeProcedureResult(routeContext, normalizedResult) as NextRouteResponse<
        TProcedure,
        TValidateOutput,
        TOnError,
        TOnValidationError
      >;
    } catch (error) {
      unstable_rethrow(error);

      const errorResponse = createResponseHelpers<unknown, InferProcedureErrorCatalog<TProcedure>>(
        errorCatalog,
      );
      const handled = await options.onError(error, {
        request,
        params: await segmentData.params,
        response: errorResponse,
        routeContext,
      });

      return normalizeProcedureResult(routeContext, handled) as NextRouteResponse<
        TProcedure,
        TValidateOutput,
        TOnError,
        TOnValidationError
      >;
    }
  };

  const definitionWithMethod = withProcedureMethod(procedure.definition, options.method);

  const shouldEnableRuntimeOutputValidation =
    definitionWithMethod.output !== undefined && outputSchema !== undefined;

  const routeDefinition = shouldEnableRuntimeOutputValidation
    ? {
        ...definitionWithMethod,
        output: {
          ...definitionWithMethod.output,
          runtime: true,
        },
      }
    : definitionWithMethod;

  return {
    [options.method]: attachProcedureDefinition(routeHandler, routeDefinition),
  } as NextRouteExports<TProcedure, TMethod, TValidateOutput, TOnError, TOnValidationError>;
};
