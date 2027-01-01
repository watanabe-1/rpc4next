import type {
  ErrorResponseCode,
  ErrorResponsePayload,
  SuccessfulResponsePayload,
  TypedRpcResponse,
} from "rpc4next/client";
import type { ContentType, HttpStatusCode } from "rpc4next/server";
import { describe, expectTypeOf, it } from "vitest";

import {
  client,
  type ExpectTrue,
  type HasJsonVariant,
  type HasStatus,
  type HasVariant,
  type HasResponseVariant,
  type SharedProcedureOnErrorResponse,
  type SharedProcedureValidationErrorResponse,
} from "./fixtures";

describe("Procedure response types", () => {
  it("preserves contract payloads and validation errors", async () => {
    const _procedureContractResponse = await client.api["procedure-contract"]
      ._userId("procedure-user")
      .$get({
        url: { query: { includePosts: "true" } },
      });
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
    expectTypeOf<typeof _procedureContractResponse>().toExtend<ExpectedProcedureContractResponse>();
    type ProcedureContractPayload = SuccessfulResponsePayload<typeof _procedureContractResponse>;
    expectTypeOf<ProcedureContractPayload>().toEqualTypeOf<{
      ok: true;
      userId: string;
      includePosts: boolean;
      source: "procedure-contract";
      requestId: string;
    }>();
    const _procedureContractPayloadFromJson = await client.api["procedure-contract"]
      ._userId("procedure-user")
      .$get({
        url: { query: { includePosts: "true" } },
      })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));

        return response.json();
      });
    expectTypeOf<
      typeof _procedureContractPayloadFromJson
    >().toEqualTypeOf<ProcedureContractPayload>();
    type _procedureContractKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof _procedureContractResponse,
        {
          ok: true;
          userId: string;
          includePosts: boolean;
          source: "procedure-contract";
          requestId: string;
        },
        200
      >
    >;
    type _procedureContractKeepsValidationError = ExpectTrue<
      HasVariant<typeof _procedureContractResponse, SharedProcedureValidationErrorResponse>
    >;
    type _procedureContractKeepsDefaultError = ExpectTrue<
      HasVariant<typeof _procedureContractResponse, SharedProcedureOnErrorResponse>
    >;
  });

  it("extracts shared error codes and forbidden details", async () => {
    const _procedureDefaultsErrorResponse = await client.api["procedure-defaults-error"].$get({
      url: { query: { mode: "deny" } },
    });
    type ProcedureDefaultsErrorPayload = ErrorResponsePayload<
      typeof _procedureDefaultsErrorResponse
    >;
    type ProcedureDefaultsErrorCode = ErrorResponseCode<typeof _procedureDefaultsErrorResponse>;
    expectTypeOf<ProcedureDefaultsErrorCode>().toEqualTypeOf<
      "BAD_REQUEST" | "FORBIDDEN" | "INTERNAL_SERVER_ERROR"
    >();
    type ProcedureDefaultsForbiddenPayload = Extract<
      ProcedureDefaultsErrorPayload,
      {
        error: {
          code: "FORBIDDEN";
        };
      }
    >;
    expectTypeOf<ProcedureDefaultsForbiddenPayload>().toExtend<{
      error: {
        code: "FORBIDDEN";
        message: string;
        details?: {
          reason: "defaults_formatter";
        };
      };
    }>();
  });

  it("infers a created response from JSON and request metadata", async () => {
    const procedureSubmitResponse = await client.api["procedure-submit"].$post({
      body: { json: { title: "procedure-submit" } },
      requestHeaders: {
        headers: { "x-procedure-test": "header-ok" },
        cookies: { session: "cookie-ok" },
      },
    });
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
    expectTypeOf<typeof procedureSubmitResponse>().toExtend<ExpectedProcedureSubmitResponse>();
    type _procedureSubmitKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof procedureSubmitResponse,
        {
          ok: true;
          title: string;
          header: string;
          session: string;
          source: "procedure-submit";
        },
        201
      >
    >;
    type _procedureSubmitKeepsValidationError = ExpectTrue<
      HasVariant<typeof procedureSubmitResponse, SharedProcedureValidationErrorResponse>
    >;
    type _procedureSubmitKeepsDefaultError = ExpectTrue<
      HasVariant<typeof procedureSubmitResponse, SharedProcedureOnErrorResponse>
    >;
  });

  it("preserves shared and route-specific authorization branches", async () => {
    const procedureGuardedResponse = await client.api["procedure-guarded"]
      ._userId("procedure-user")
      .$get({
        url: { query: { includeDrafts: "true" } },
        requestHeaders: {
          headers: {
            "x-demo-user": "procedure-user",
            "x-demo-role": "editor",
          },
        },
      });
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
    expectTypeOf<typeof procedureGuardedResponse>().toExtend<ExpectedProcedureGuardedResponse>();
    type _procedureGuardedKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof procedureGuardedResponse,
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
        200
      >
    >;
    type _procedureGuardedKeepsValidationError = ExpectTrue<
      HasStatus<typeof procedureGuardedResponse, 400>
    >;
    type _procedureGuardedKeepsUnauthorized = ExpectTrue<
      HasResponseVariant<
        typeof procedureGuardedResponse,
        {
          error: {
            code: "UNAUTHORIZED";
            message: string;
            details?: { reason: "missing_demo_user" };
          };
        },
        401
      >
    >;
    type _procedureGuardedKeepsSuspendedForbidden = ExpectTrue<
      HasResponseVariant<
        typeof procedureGuardedResponse,
        {
          error: {
            code: "FORBIDDEN";
            message: string;
            details?: { reason: "suspended_account" };
          };
        },
        403
      >
    >;
    type _procedureGuardedKeepsEditorForbidden = ExpectTrue<
      HasResponseVariant<
        typeof procedureGuardedResponse,
        {
          error: {
            code: "FORBIDDEN";
            message: string;
            details?: { reason: "editor_only" };
          };
        },
        403
      >
    >;
    type _procedureGuardedKeepsPlanRequired = ExpectTrue<
      HasResponseVariant<
        typeof procedureGuardedResponse,
        {
          error: {
            code: "PLAN_REQUIRED";
            message: string;
            details?: { reason: "plan_upgrade_required" };
          };
        },
        402
      >
    >;
  });

  it("includes failures from output validation", async () => {
    const procedureInvalidOutputResponse = await client.api["procedure-invalid-output"].$get();
    type ExpectedProcedureInvalidOutputResponse =
      | TypedRpcResponse<
          {
            ok: true;
            source: "procedure-invalid-output";
            result: string;
          },
          200,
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
      | SharedProcedureValidationErrorResponse;
    expectTypeOf<
      typeof procedureInvalidOutputResponse
    >().toExtend<ExpectedProcedureInvalidOutputResponse>();
    type _procedureInvalidOutputKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof procedureInvalidOutputResponse,
        {
          ok: true;
          source: "procedure-invalid-output";
          result: string;
        },
        200
      >
    >;
    type _procedureInvalidOutputKeepsValidationError = ExpectTrue<
      HasVariant<typeof procedureInvalidOutputResponse, SharedProcedureValidationErrorResponse>
    >;
    type _procedureInvalidOutputKeepsOutputValidationError = ExpectTrue<
      HasVariant<typeof procedureInvalidOutputResponse, SharedProcedureOnErrorResponse>
    >;
  });

  it("infers responses to form submissions", async () => {
    const procedureFormDataResponse = await client.api["procedure-form-data"].$post({
      body: { formData: new FormData() },
    });
    type ExpectedProcedureFormDataResponse =
      | TypedRpcResponse<
          {
            ok: true;
            displayName: string;
            filename: string;
            tags: (string | null)[];
            source: "procedure-form-data";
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
    expectTypeOf<typeof procedureFormDataResponse>().toExtend<ExpectedProcedureFormDataResponse>();
    type _procedureFormDataKeepsSuccess = ExpectTrue<
      HasResponseVariant<
        typeof procedureFormDataResponse,
        {
          ok: true;
          displayName: string;
          filename: string;
          tags: (string | null)[];
          source: "procedure-form-data";
        },
        200
      >
    >;
    type _procedureFormDataKeepsValidationError = ExpectTrue<
      HasVariant<typeof procedureFormDataResponse, SharedProcedureValidationErrorResponse>
    >;
    type _procedureFormDataKeepsDefaultError = ExpectTrue<
      HasVariant<typeof procedureFormDataResponse, SharedProcedureOnErrorResponse>
    >;
  });

  it("preserves file download metadata", async () => {
    const procedureFileDownloadResponse = await client.api["procedure-file-download"].$get();
    type ExpectedProcedureFileDownloadResponse =
      | TypedRpcResponse<string, 200, "text/csv">
      | SharedProcedureValidationErrorResponse
      | SharedProcedureOnErrorResponse;
    expectTypeOf<
      typeof procedureFileDownloadResponse
    >().toExtend<ExpectedProcedureFileDownloadResponse>();
    type _procedureFileDownloadKeepsSuccess = ExpectTrue<
      HasResponseVariant<typeof procedureFileDownloadResponse, string, 200, "text/csv">
    >;
  });

  it("includes the custom validation response", async () => {
    const procedureValidationBranchResponse = await client.api["procedure-validation-branch"].$get({
      url: { query: { page: "1" } },
    });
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
    expectTypeOf<
      typeof procedureValidationBranchResponse
    >().toExtend<ExpectedProcedureValidationBranchResponse>();
    type _procedureValidationBranchKeepsSuccess = ExpectTrue<
      HasStatus<typeof procedureValidationBranchResponse, 200>
    >;
    type _procedureValidationBranchKeepsValidationError = ExpectTrue<
      HasStatus<typeof procedureValidationBranchResponse, 400>
    >;
    type _procedureValidationBranchKeepsCustomValidationBranch = ExpectTrue<
      HasJsonVariant<
        typeof procedureValidationBranchResponse,
        {
          ok: false;
          source: "procedure-validation-branch";
          target: "query";
          issueCount: number | null;
          receivedPage?: string;
        }
      >
    >;
  });
});
