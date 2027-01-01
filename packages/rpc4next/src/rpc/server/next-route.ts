import { unstable_rethrow } from "next/navigation";
import type { NextRequest, NextResponse } from "next/server";
import type { HttpMethod } from "rpc4next-shared";

import type { ContentType } from "../lib/content-type-types";
import { collectRepeatedValues } from "../lib/entries";
import type { HttpStatusCode, SuccessfulHttpStatusCode } from "../lib/http-status-code-types";
import type { JsonParsed } from "../lib/json-types";
import { searchParamsToObject } from "../lib/search-params";
import type { DefaultRpcErrorCatalog, RpcErrorCatalog, RpcErrorStatus } from "./error";
import {
  applyMiddlewareResult,
  assertInputSchemas,
  type ExecutionMiddleware,
  getOutputSchema,
  type HandledProcedureCarrier as ProcedureTypeCarrier,
  type InferProcedureDefinition,
  type InferProcedureHandlerContext,
  type InferProcedureHandlerResult,
  type ProcedureHasInputSchema,
  type ProcedureIsRouteBound,
} from "./next-procedure";
import type { ProcedureOnError, ProcedureOnErrorResult } from "./on-error";
import type { ProcedureResult } from "./procedure";
import type {
  AnyProcedureOnError,
  AnyProcedureValidationErrorHandler,
} from "./procedure-adapter-types";
import { attachProcedureDefinition } from "./procedure-definition";
import {
  getProcedureSteps,
  normalizeProcedureResult,
  withProcedureMethod,
} from "./procedure-internals";
import type {
  MergeProcedureDefinition,
  ProcedureDefinition,
  ProcedureInputContract,
  ProcedureInputTarget,
  ProcedureValidationErrorHandlerResult,
  ProcedureValidationErrorResponseMap,
  WithProcedureDefinition,
} from "./procedure-types";
import { cookiesToObject, entriesToNullPrototypeObject } from "./request-values";
import {
  createResponseHelpers,
  createRouteContext,
  getResponseHelperMetadata,
} from "./route-context";
import { getStandardSchemaMessage, parseOutputWithSchema } from "./standard-schema";
import type { Params, ResponseHelpers, TypedBodyResponse, TypedNextResponse } from "./types";

const isValidationTerminalResult = (
  value: ProcedureValidationErrorHandlerResult,
): value is Response | NextResponse | ProcedureResult => {
  return value !== undefined;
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

  if (target === "json" || target === "formData") {
    try {
      const value =
        target === "json"
          ? await request.json()
          : collectRepeatedValues((await request.formData()).entries());

      return { ok: true as const, value };
    } catch {
      return {
        ok: false as const,
        target,
        message: target === "json" ? "Invalid JSON body." : "Invalid form-data body.",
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
    value: cookiesToObject(request.cookies.getAll()),
  };
};

type ProcedureRouteExecutionContext<
  TOutput = unknown,
  TErrorCatalog extends RpcErrorCatalog = DefaultRpcErrorCatalog,
> = Record<ProcedureInputTarget, unknown> & {
  request: NextRequest;
  response: ResponseHelpers<TOutput, TErrorCatalog>;
  ctx: Record<string, unknown>;
};

type NextRouteMethodConstraint<
  TProcedure extends ProcedureTypeCarrier,
  TMethod extends HttpMethod | undefined,
> =
  ProcedureIsRouteBound<TProcedure> extends false
    ? {
        __error__: "Route method terminals only accept procedures that were bound with forRoute(routeContract).";
      }
    : TMethod extends "GET" | "HEAD"
      ? ProcedureHasInputSchema<TProcedure, "json"> extends true
        ? {
            __error__: "JSON input contracts are not supported for GET or HEAD procedures.";
          }
        : ProcedureHasInputSchema<TProcedure, "formData"> extends true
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

type InferProcedureMiddlewareTerminalResult<TProcedure extends ProcedureTypeCarrier> =
  TProcedure extends {
    middlewareTerminalResult: infer TResult;
  }
    ? TResult
    : never;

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
  | (IsNever<InferProcedureHandlerResult<TProcedure>> extends true
      ? TypedNextResponse<unknown, HttpStatusCode, ContentType>
      : NormalizeProcedureOutputResult<InferProcedureHandlerResult<TProcedure>, TProcedure>)
  | NormalizeProcedureOutputResult<InferProcedureMiddlewareTerminalResult<TProcedure>, TProcedure>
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

  if (result.redirect !== undefined) {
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

  // Let Fetch infer the new body's type and multipart boundary unless the caller set it.
  if (helperMetadata.inferredContentType === headers.get("content-type")) {
    headers.delete("content-type");
  }

  return routeContext.body(parsedValue, init);
};

const validateRouteInput = async (
  target: ProcedureInputTarget,
  input: ProcedureDefinition["input"],
  request: NextRequest,
  segmentData: { params: Promise<Params> },
  response: ResponseHelpers<unknown, RpcErrorCatalog>,
  sharedOnValidationError: AnyProcedureValidationErrorHandler | undefined,
) => {
  const schema = input?.contracts?.[target];
  if (!schema) return { ok: true as const, value: undefined };

  if (
    (target === "json" || target === "formData") &&
    (request.method === "GET" || request.method === "HEAD")
  ) {
    const bodyType = target === "json" ? "JSON" : "FormData";

    return {
      ok: false as const,
      response: response.error("BAD_REQUEST", {
        message: bodyType + " input contracts are not supported for GET or HEAD requests.",
      }),
    };
  }

  const inputOptions = input?.options ?? {};
  const contractValue = await getContractValue(request, segmentData, target);
  if (!contractValue.ok) {
    const hookResult = await (inputOptions[target]?.onValidationError ?? sharedOnValidationError)?.(
      {
        kind: "parse",
        target: contractValue.target,
        request,
        response,
      },
    );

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

  const hookResult = await (inputOptions[target]?.onValidationError ?? sharedOnValidationError)?.({
    kind: "validation",
    target,
    value: rawValue,
    issues: result.issues,
    request,
    response,
  });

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
  type ExecutionContext = ProcedureRouteExecutionContext<
    InferProcedureDeclaredOutput<TProcedure>,
    InferProcedureErrorCatalog<TProcedure>
  >;
  const pipelineSteps = [
    ...procedure.middlewares,
  ] as unknown as ExecutionMiddleware<ExecutionContext>[];

  const outputSchema = getOutputSchema(procedure.definition.output);

  const inputContracts = procedure.definition.input?.contracts ?? {};
  if (inputContracts.json && inputContracts.formData) {
    throw new Error(
      "Procedure body contracts are mutually exclusive; use either .json(schema) or .formData(schema), not both.",
    );
  }
  assertInputSchemas(inputContracts);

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
      const executionContext: ExecutionContext = {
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
          const inputResult = await validateRouteInput(
            step.target,
            procedure.definition.input,
            request,
            segmentData,
            response as unknown as ResponseHelpers<unknown, RpcErrorCatalog>,
            options.onValidationError,
          );
          if (!inputResult.ok) {
            return normalizeProcedureResult(
              routeContext,
              inputResult.response,
            ) as NextRouteResponse<TProcedure, TValidateOutput, TOnError, TOnValidationError>;
          }
          executionContext[step.target] = inputResult.value;
        } else {
          const value = await pipelineSteps[step.middleware]?.(executionContext);
          terminal = applyMiddlewareResult(executionContext, value);
          if (terminal !== undefined) break;
        }
      }
      let result =
        terminal ?? (await handler(executionContext as InferProcedureHandlerContext<TProcedure>));

      if (outputSchema !== undefined) {
        const output = getProcedureOutputValidationValue(result);
        if (output !== undefined) {
          const parsed = await parseOutputWithSchema(outputSchema, output.value);
          result = applyParsedProcedureOutput(routeContext, result, parsed) ?? result;
        }
      }

      return normalizeProcedureResult(routeContext, result) as NextRouteResponse<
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
