import type { TypedRpcResponse } from "rpc4next/client";
import type { ContentType, HttpStatusCode, RouteValidationErrorContext } from "rpc4next/server";

import type { rpcClient } from "@/lib/rpc-client";

type SharedProcedureOnErrorResponse = TypedRpcResponse<
  {
    error: {
      code: "INTERNAL_SERVER_ERROR";
      message: string;
      details?: unknown;
    };
  },
  500,
  "application/json"
>;
type SharedProcedureValidationErrorResponse = TypedRpcResponse<
  {
    error: {
      code: "BAD_REQUEST";
      message: string;
      details?: {
        target: RouteValidationErrorContext["target"];
        issues: Array<{
          message: string;
          path: string[];
        }>;
      };
    };
  },
  400,
  "application/json"
>;

type ProcedureContractGet = ReturnType<
  (typeof rpcClient.api)["procedure-contract"]["_userId"]
>["$get"];
type ProcedureContractResponse = Awaited<ReturnType<ProcedureContractGet>>;
type ExpectedProcedureContractResponse =
  | TypedRpcResponse<
      {
        ok: true;
        userId: string;
        includePosts: boolean;
        source: "procedure-contract";
        requestId: string;
      },
      200,
      "application/json"
    >
  | TypedRpcResponse<
      {
        error: {
          code: "BAD_REQUEST";
          message: string;
          details?: unknown;
        };
      },
      400,
      "application/json"
    >
  | SharedProcedureOnErrorResponse;
const _procedureContractFromActual: ExpectedProcedureContractResponse =
  {} as ProcedureContractResponse;
const _procedureContractFromExpected: ProcedureContractResponse =
  {} as ExpectedProcedureContractResponse;

type ProcedureSubmitPost = (typeof rpcClient.api)["procedure-submit"]["$post"];
type ProcedureSubmitResponse = Awaited<ReturnType<ProcedureSubmitPost>>;
type ExpectedProcedureSubmitResponse =
  | TypedRpcResponse<
      {
        ok: true;
        title: string;
        header: string;
        session: string;
        source: "procedure-submit";
      },
      201,
      "application/json"
    >
  | TypedRpcResponse<
      {
        error: {
          code: "BAD_REQUEST";
          message: string;
          details?: unknown;
        };
      },
      400,
      "application/json"
    >
  | SharedProcedureOnErrorResponse;
const _procedureSubmitFromActual: ExpectedProcedureSubmitResponse = {} as ProcedureSubmitResponse;
const _procedureSubmitFromExpected: ProcedureSubmitResponse = {} as ExpectedProcedureSubmitResponse;

type ProcedureGuardedGet = ReturnType<
  (typeof rpcClient.api)["procedure-guarded"]["_userId"]
>["$get"];
type ProcedureGuardedResponse = Awaited<ReturnType<ProcedureGuardedGet>>;
type ExpectedProcedureGuardedResponse =
  | TypedRpcResponse<
      {
        ok: true;
        userId: string;
        includeDrafts: boolean;
        role: "reader" | "editor";
        organizationId: string;
        plan: "pro" | "enterprise";
        source: "procedure-guarded";
        requestId: string;
        traceId: string;
      },
      200,
      "application/json"
    >
  | TypedRpcResponse<
      {
        error: {
          code: "BAD_REQUEST";
          message: string;
          details?: unknown;
        };
      },
      400,
      "application/json"
    >
  | TypedRpcResponse<
      {
        error: {
          code: "INTERNAL_SERVER_ERROR";
          message: string;
          details?: unknown;
        };
      },
      500,
      "application/json"
    >
  | TypedRpcResponse<
      {
        error: {
          code: "UNAUTHORIZED";
          message: string;
          details?: { reason: "missing_demo_user" };
        };
      },
      401,
      "application/json"
    >
  | TypedRpcResponse<
      {
        error: {
          code: "FORBIDDEN";
          message: string;
          details?: { reason: "suspended_account" };
        };
      },
      403,
      "application/json"
    >
  | TypedRpcResponse<
      {
        error: {
          code: "FORBIDDEN";
          message: string;
          details?: { reason: "editor_only" };
        };
      },
      403,
      "application/json"
    >
  | TypedRpcResponse<
      {
        error: {
          code: "PLAN_REQUIRED";
          message: string;
          details?: { reason: "plan_upgrade_required" };
        };
      },
      402,
      "application/json"
    >;
const _procedureGuardedFromActual: ExpectedProcedureGuardedResponse =
  {} as ProcedureGuardedResponse;
const _procedureGuardedFromExpected: ProcedureGuardedResponse =
  {} as ExpectedProcedureGuardedResponse;

type ProcedureValidationBranchGet = (typeof rpcClient.api)["procedure-validation-branch"]["$get"];
type ProcedureValidationBranchResponse = Awaited<ReturnType<ProcedureValidationBranchGet>>;
type ExpectedProcedureValidationBranchResponse =
  | TypedRpcResponse<
      {
        ok: true;
        source: "procedure-validation-branch";
        page: number | null;
      },
      200,
      "application/json"
    >
  | TypedRpcResponse<
      {
        error: {
          code: "BAD_REQUEST";
          message: string;
          details?: unknown;
        };
      },
      400,
      "application/json"
    >
  | TypedRpcResponse<
      {
        ok: false;
        source: "procedure-validation-branch";
        target: "query";
        issueCount: number | null;
        receivedPage?: string;
      },
      HttpStatusCode,
      ContentType
    >
  | SharedProcedureOnErrorResponse;
const _procedureValidationBranchFromActual: ExpectedProcedureValidationBranchResponse =
  {} as ProcedureValidationBranchResponse;

type NativeResponseGet = (typeof rpcClient.api)["next-native-response"]["$get"];
type NativeResponse = Awaited<ReturnType<NativeResponseGet>>;
type ExpectedNativeResponse = TypedRpcResponse<unknown, HttpStatusCode, ContentType>;
const _nativeResponseFromActual: ExpectedNativeResponse = {} as NativeResponse;
const _nativeResponseFromExpected: NativeResponse = {} as ExpectedNativeResponse;

type RedirectGet = (typeof rpcClient.api)["redirect-me"]["$get"];
type RedirectResponse = Awaited<ReturnType<RedirectGet>>;
type ExpectedRedirectResponse =
  | TypedRpcResponse<undefined, 307, "">
  | SharedProcedureValidationErrorResponse
  | SharedProcedureOnErrorResponse;
const _redirectFromActual: ExpectedRedirectResponse = {} as RedirectResponse;
const _redirectFromExpected: RedirectResponse = {} as ExpectedRedirectResponse;
