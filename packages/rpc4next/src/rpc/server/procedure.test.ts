import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import type { ContentType } from "../lib/content-type-types";
import type { HttpStatusCode } from "../lib/http-status-code-types";
import { defineRpcErrors } from "./error";
import {
  defaultProcedureOnError,
  type ProcedureOnError,
  type ProcedureOnErrorResult,
} from "./on-error";
import { createPageProcedure, createRouteProcedure, procedure } from "./procedure";
import { getProcedureDefinition } from "./procedure-definition";
import type {
  ProcedureInputTarget,
  ProcedureRouteContract,
  ProcedureValidationErrorHandler,
  ProcedureValidationErrorHandlerResult,
} from "./procedure-types";
import type { StandardSchemaV1 } from "./standard-schema";
import type { ResponseHelpers, TypedNextResponse } from "./types";

type ExpectTrue<T extends true> = T;
type ResponseJson<TResponse> = TResponse extends { json: () => Promise<infer TJson> }
  ? TJson
  : never;
type ResponseStatus<TResponse> = TResponse extends { readonly status: infer TStatus }
  ? TStatus
  : never;
type HasJsonVariant<TResponse, TJson> = [Extract<ResponseJson<TResponse>, TJson>] extends [never]
  ? false
  : true;
type HasStatus<TResponse, TStatus extends number> =
  TStatus extends ResponseStatus<TResponse> ? true : false;
type HasVariant<TUnion, TVariant> = [Extract<TUnion, TVariant>] extends [never] ? false : true;
type HasResponseVariant<
  TResponse,
  TJson,
  TStatus extends HttpStatusCode,
  TContentType extends ContentType = "application/json",
> = HasVariant<TResponse, TypedNextResponse<TJson, TStatus, TContentType>>;

describe("procedure builder type definitions", () => {
  const guardedUserRouteContract = {
    pathname: "/api/procedure-guarded/[userId]",
    params: {} as { userId: string },
  } as ProcedureRouteContract<"/api/procedure-guarded/[userId]", { userId: string }>;

  const staticPageRouteContract = {
    pathname: "/patterns/search",
    params: {} as Record<never, never>,
  } as ProcedureRouteContract<"/patterns/search", Record<never, never>>;

  const parsePage: StandardSchemaV1<{ page?: string | string[] }, { page: number }> = {
    "~standard": {
      version: 1,
      vendor: "rpc4next-test",
      types: {
        input: {} as { page?: string | string[] },
        output: {} as { page: number },
      },
      validate: (value) => {
        const input =
          typeof value === "object" && value !== null
            ? (value as { page?: string | string[] })
            : {};
        const page = "page" in input ? input.page : "";
        const first = Array.isArray(page) ? page[0] : page;
        const parsed = Number(first ?? "1");

        if (!Number.isInteger(parsed) || parsed < 1) {
          return {
            issues: [{ message: "page must be a positive integer" }],
          };
        }

        return {
          value: { page: parsed },
        };
      },
    },
  };

  const userIdSchema: StandardSchemaV1<{ userId: string }, { userId: string }> = {
    "~standard": {
      version: 1,
      vendor: "rpc4next-test",
      types: {
        input: {} as { userId: string },
        output: {} as { userId: string },
      },
      validate: (value) => ({
        value: value as { userId: string },
      }),
    },
  };

  const invalidUserIdSchema: StandardSchemaV1<{ userId?: string }, { userId?: string }> = {
    "~standard": {
      version: 1,
      vendor: "rpc4next-test",
      types: {
        input: {} as { userId?: string },
        output: {} as { userId?: string },
      },
      validate: (value) => ({
        value: value as { userId?: string },
      }),
    },
  };

  const requestIdHeaderSchema: StandardSchemaV1<
    { "x-request-id": string },
    { "x-request-id": string }
  > = {
    "~standard": {
      version: 1,
      vendor: "rpc4next-test",
      types: {
        input: {} as { "x-request-id": string },
        output: {} as { "x-request-id": string },
      },
      validate: (value) => ({
        value: value as { "x-request-id": string },
      }),
    },
  };

  const roleHeaderSchema: StandardSchemaV1<
    { "x-demo-role"?: "reader" | "editor" },
    { "x-demo-role"?: "reader" | "editor" }
  > = {
    "~standard": {
      version: 1,
      vendor: "rpc4next-test",
      types: {
        input: {} as { "x-demo-role"?: "reader" | "editor" },
        output: {} as { "x-demo-role"?: "reader" | "editor" },
      },
      validate: (value) => ({
        value: value as { "x-demo-role"?: "reader" | "editor" },
      }),
    },
  };

  const includeDraftsSchema: StandardSchemaV1<
    { includeDrafts?: "true" | "false" },
    { includeDrafts?: "true" | "false" }
  > = {
    "~standard": {
      version: 1,
      vendor: "rpc4next-test",
      types: {
        input: {} as { includeDrafts?: "true" | "false" },
        output: {} as { includeDrafts?: "true" | "false" },
      },
      validate: (value) => ({
        value: value as { includeDrafts?: "true" | "false" },
      }),
    },
  };

  const titleSchema: StandardSchemaV1<{ title: string }, { title: string }> = {
    "~standard": {
      version: 1,
      vendor: "rpc4next-test",
      types: {
        input: {} as { title: string },
        output: {} as { title: string },
      },
      validate: (value) => ({
        value: value as { title: string },
      }),
    },
  };

  const avatarSchema: StandardSchemaV1<{ avatar: string }, { avatar: string }> = {
    "~standard": {
      version: 1,
      vendor: "rpc4next-test",
      types: {
        input: {} as { avatar: string },
        output: {} as { avatar: string },
      },
      validate: (value) => ({
        value: value as { avatar: string },
      }),
    },
  };

  it("supports custom procedure validators without zod coupling", () => {
    const customValidatorProcedure = procedure.query(parsePage).handle(({ query }) => {
      const _query: { page: number } = query;

      return {
        status: 200 as const,
      };
    });

    expectTypeOf(customValidatorProcedure.handler).parameters.toExtend<
      [
        {
          query: {
            page: number;
          };
        },
      ]
    >();
  });

  it("limits handle context to validated inputs only", () => {
    procedure.query(parsePage).handle((context) => {
      const { query, request, ctx, response } = context;
      const _query: { page: number } = query;
      const _request: Request = request;
      const _ctx: Record<never, never> = ctx;
      const _response = response.json({
        page: query.page,
      });

      // @ts-expect-error params are not available without params(schema)
      const _contextParams = context.params;
      // @ts-expect-error json is not available without json(schema)
      const _contextJson = context.json;

      return {
        status: 200 as const,
      };
    });

    expect(true).toBe(true);
  });

  it("types response helpers against explicit output contracts", () => {
    procedure
      .output(z.object({ ok: z.literal(true), count: z.number() }))
      .handle(({ response }) => {
        response.json({
          ok: true,
          count: 1,
        });

        response.json({
          // @ts-expect-error response.json payload should follow the output contract
          ok: false,
          count: 1,
        });

        return response.json({
          ok: true,
          count: 1,
        });
      });

    expect(true).toBe(true);
  });

  it("rejects formData after json at compile time", () => {
    expect(() => {
      procedure
        .json(titleSchema)
        // @ts-expect-error formData is not available after json(schema)
        .formData(titleSchema);
    }).toThrow(
      "Procedure body contracts are mutually exclusive; use either .json(schema) or .formData(schema), not both.",
    );

    expect(true).toBe(true);
  });

  it("rejects json after formData at compile time", () => {
    expect(() => {
      procedure
        .formData(titleSchema)
        // @ts-expect-error json is not available after formData(schema)
        .json(titleSchema);
    }).toThrow(
      "Procedure body contracts are mutually exclusive; use either .json(schema) or .formData(schema), not both.",
    );

    expect(true).toBe(true);
  });

  it("omits once-only input contract methods after they are used", () => {
    expect(() => {
      procedure
        .headers(requestIdHeaderSchema)
        // @ts-expect-error headers is not available after headers(schema)
        .headers(roleHeaderSchema);
    }).toThrow('Procedure input contract for "headers" has already been declared.');

    expect(() => {
      procedure
        .json(titleSchema)
        // @ts-expect-error json is not available after json(schema)
        .json(titleSchema);
    }).toThrow('Procedure input contract for "json" has already been declared.');

    expect(() => {
      procedure
        .params(userIdSchema)
        // @ts-expect-error params is not available after params(schema)
        .params(userIdSchema);
    }).toThrow('Procedure input contract for "params" has already been declared.');

    expect(() => {
      procedure
        .query(parsePage)
        // @ts-expect-error query is not available after query(schema)
        .query(parsePage);
    }).toThrow('Procedure input contract for "query" has already been declared.');

    expect(() => {
      procedure
        .cookies(requestIdHeaderSchema)
        // @ts-expect-error cookies is not available after cookies(schema)
        .cookies(requestIdHeaderSchema);
    }).toThrow('Procedure input contract for "cookies" has already been declared.');
  });

  it("omits other once-only builder methods after they are used", () => {
    expect(() => {
      procedure
        .forRoute(guardedUserRouteContract)
        // @ts-expect-error forRoute is not available after forRoute(routeContract)
        .forRoute(guardedUserRouteContract);
    }).toThrow("Procedure route binding has already been declared.");

    expect(() => {
      procedure
        .output(z.object({ ok: z.literal(true) }))
        // @ts-expect-error output is not available after output(schema)
        .output(z.object({ ok: z.literal(true) }));
    }).toThrow("Procedure output contract has already been declared.");

    // @ts-expect-error route/page presets should start from createRouteProcedure/createPageProcedure
    const _procedureDefaults = procedure.defaults;

    // @ts-expect-error project error catalogs should be passed to createRouteProcedure({ errors })
    const _procedureErrors = procedure.errors;

    const configuredProcedure = procedure.meta({
      summary: "configured",
    });

    // @ts-expect-error preset defaults should stay off bare procedure chains
    const _configuredProcedureDefaults = configuredProcedure.defaults;

    // @ts-expect-error preset error catalogs should stay off bare procedure chains
    const _configuredProcedureErrors = configuredProcedure.errors;

    const routePreset = createRouteProcedure({ onError: defaultProcedureOnError });
    const pagePreset = createPageProcedure({ onError: () => null });

    // @ts-expect-error route preset defaults cannot be declared twice
    const _routePresetDefaults = routePreset.defaults;
    // @ts-expect-error route preset errors must be supplied when creating the preset
    const _routePresetErrors = routePreset.errors;
    // @ts-expect-error page preset defaults cannot be declared twice
    const _pagePresetDefaults = pagePreset.defaults;
    // @ts-expect-error page preset does not expose error catalog configuration
    const _pagePresetErrors = pagePreset.errors;
  });

  it("keeps repeatedly composable builder methods available", () => {
    const composedProcedure = procedure
      .meta({
        summary: "first",
      })
      .meta({
        summary: "second",
      })
      .use(() => ({
        ctx: {
          first: true as const,
        },
      }))
      .use(({ ctx }) => ({
        ctx: {
          second: ctx.first,
        },
      }))
      .handle(({ ctx }) => {
        const _ctx: {
          first: true;
          second: true;
        } = ctx;

        return {
          status: 204 as const,
        };
      });

    expectTypeOf(composedProcedure.handler).parameters.toExtend<
      [
        {
          ctx: {
            first: true;
            second: true;
          };
        },
      ]
    >();
  });

  it("widens middleware context across multiple use calls", () => {
    const contextProcedure = procedure
      .headers(requestIdHeaderSchema)
      .use(({ headers }) => ({
        ctx: {
          requestId: headers["x-request-id"],
        },
      }))
      .use(({ ctx }) => ({
        ctx: {
          traceId: `${ctx.requestId}:trace`,
        },
      }))
      .handle(({ ctx }) => {
        const _ctx: {
          requestId: string;
          traceId: string;
        } = ctx;

        return {
          status: 204 as const,
        };
      });

    expectTypeOf(contextProcedure.handler).parameters.toExtend<
      [
        {
          ctx: {
            requestId: string;
            traceId: string;
          };
        },
      ]
    >();
  });

  it("applies reusable base middleware from the current builder context", () => {
    const guardedProcedure = procedure
      .headers(roleHeaderSchema)
      .use((context) => {
        const { headers, request, ctx, response } = context;
        const role: "reader" | "editor" = headers["x-demo-role"] ?? "reader";
        const _request: Request = request;
        const _ctx: Record<never, never> = ctx;
        const _response: ResponseHelpers = response;

        // @ts-expect-error query is not available without query(schema)
        const _contextQuery = context.query;

        if (role !== "editor") {
          return response.error("FORBIDDEN", {
            message: "Editor role required.",
            details: { reason: "editor_only" as const },
          });
        }

        return {
          ctx: {
            viewer: {
              role,
            },
          },
        };
      })
      .use(({ ctx }) => ({
        ctx: {
          requestId: `role:${ctx.viewer.role}`,
        },
      }))
      .handle(({ ctx }) => {
        const _ctx: {
          viewer: {
            role: "editor";
          };
          requestId: string;
        } = ctx;

        return {
          status: 204 as const,
        };
      });

    expectTypeOf(guardedProcedure.handler).parameters.toExtend<
      [
        {
          ctx: {
            viewer: {
              role: "editor";
            };
            requestId: string;
          };
        },
      ]
    >();
  });

  it("binds project-level error catalogs from createRouteProcedure to route response helpers", () => {
    const errors = defineRpcErrors({
      PLAN_REQUIRED: { status: 402, message: "Plan required" },
    });

    const appOnError = ((_error, { response }) => {
      return response.error("PLAN_REQUIRED");
    }) satisfies ProcedureOnError<ProcedureOnErrorResult, typeof errors>;
    const appOnValidationError = (({ response }) =>
      response.error("PLAN_REQUIRED")) satisfies ProcedureValidationErrorHandler<
      ProcedureInputTarget,
      unknown,
      ProcedureValidationErrorHandlerResult,
      typeof errors
    >;
    const appProcedure = createRouteProcedure({
      errors,
      onError: appOnError,
      onValidationError: appOnValidationError,
    });
    const guardedProcedure = appProcedure
      .use(({ response }) =>
        response.error("PLAN_REQUIRED", {
          details: { plan: "pro" as const },
        }),
      )
      .handle(({ response }) => response.error("PLAN_REQUIRED"));

    type RouteResponse =
      | Awaited<ReturnType<(typeof guardedProcedure)["handler"]>>
      | (typeof guardedProcedure)["middlewareTerminalResult"];
    type DefaultsOnErrorResponse = Awaited<ReturnType<typeof appOnError>>;
    type DefaultsOnValidationErrorResponse = Awaited<ReturnType<typeof appOnValidationError>>;

    expectTypeOf<RouteResponse>().toExtend<
      | TypedNextResponse<
          {
            error: {
              code: "PLAN_REQUIRED";
              message: string;
              details: {
                plan: "pro";
              };
            };
          },
          402,
          "application/json"
        >
      | TypedNextResponse<
          {
            error: {
              code: "PLAN_REQUIRED";
              message: string;
            };
          },
          402,
          "application/json"
        >
    >();
    expectTypeOf<DefaultsOnErrorResponse>().toExtend<
      TypedNextResponse<
        {
          error: {
            code: "PLAN_REQUIRED";
            message: string;
          };
        },
        402,
        "application/json"
      >
    >();
    expectTypeOf<DefaultsOnValidationErrorResponse>().toExtend<
      TypedNextResponse<
        {
          error: {
            code: "PLAN_REQUIRED";
            message: string;
          };
        },
        402,
        "application/json"
      >
    >();
    appProcedure.handle(({ response }) => response.error("PLAN_REQUIRED"));

    appProcedure.handle(({ response }) => {
      // @ts-expect-error codes outside the project catalog are rejected
      return response.error("PAYMENT_REQUIRED");
    });
  });

  it("merges partial project-level error catalogs with default codes", () => {
    const errors = defineRpcErrors({
      PLAN_REQUIRED: { status: 402, message: "Plan required" },
    });
    const onError = ((_error, { response }) =>
      response.error("INTERNAL_SERVER_ERROR")) satisfies ProcedureOnError<
      ProcedureOnErrorResult,
      typeof errors
    >;
    const appProcedure = createRouteProcedure({
      errors,
      onError,
    });

    appProcedure.handle(({ response }) => {
      response.error("BAD_REQUEST");
      response.error("PLAN_REQUIRED");

      // @ts-expect-error codes outside the merged project catalog are rejected
      response.error("PAYMENT_REQUIRED");

      return response.error("INTERNAL_SERVER_ERROR");
    });

    expect(true).toBe(true);
  });

  it("uses the default error catalog when createRouteProcedure has no errors option", () => {
    const appProcedure = createRouteProcedure({
      onError: defaultProcedureOnError,
    });

    appProcedure.handle(({ response }) => {
      response.error("BAD_REQUEST");

      // @ts-expect-error project-only codes are rejected without a custom catalog
      response.error("PLAN_REQUIRED");

      return response.error("INTERNAL_SERVER_ERROR");
    });

    expect(true).toBe(true);
  });

  it("uses createRouteProcedure catalog statuses for implicit route error responses", () => {
    const errors = defineRpcErrors({
      BAD_REQUEST: { status: 422, message: "Invalid input" },
      INTERNAL_SERVER_ERROR: { status: 503, message: "Service unavailable" },
    });
    const okOutputSchema: StandardSchemaV1<unknown, { ok: true }> = {
      "~standard": {
        version: 1,
        vendor: "rpc4next-test",
        types: {
          input: {} as unknown,
          output: {} as { ok: true },
        },
        validate: (value) => ({
          value: value as { ok: true },
        }),
      },
    };
    const onError = ((_error, { response }) =>
      response.error("INTERNAL_SERVER_ERROR")) satisfies ProcedureOnError<
      ProcedureOnErrorResult,
      typeof errors
    >;

    const appProcedure = createRouteProcedure({
      errors,
      onError,
    });

    const { GET: route } = appProcedure
      .forRoute(staticPageRouteContract)
      .query(parsePage)
      .output(okOutputSchema)
      .handle(() => ({
        body: {
          ok: true as const,
        },
      }))
      .get({});

    type RouteResponse = Awaited<ReturnType<typeof route>>;
    type _implicitBadRequestUsesCatalogStatus = ExpectTrue<
      HasResponseVariant<
        RouteResponse,
        {
          error: {
            code: "BAD_REQUEST";
            message: string;
          };
        },
        422
      >
    >;
    type _implicitInternalErrorUsesCatalogStatus = ExpectTrue<
      HasResponseVariant<
        RouteResponse,
        {
          error: {
            code: "INTERNAL_SERVER_ERROR";
            message: string;
          };
        },
        503
      >
    >;
    expectTypeOf<RouteResponse>().toExtend<Response>();
  });

  it("limits middleware context to validated inputs only", () => {
    procedure
      .query(parsePage)
      .use((context) => {
        const _query: { page: number } = context.query;
        const _request: Request = context.request;
        const _ctx: Record<never, never> = context.ctx;
        const _response: ResponseHelpers = context.response;

        // @ts-expect-error params are not available without params(schema)
        const _contextParams = context.params;
        // @ts-expect-error json is not available without json(schema)
        const _contextJson = context.json;

        return undefined;
      })
      .handle(({ query }) => ({
        body: {
          page: query.page,
        },
      }));

    expect(true).toBe(true);
  });

  it("exposes params to middleware after params(schema)", () => {
    procedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .use(({ params }) => ({
        ctx: {
          requestId: params.userId,
        },
      }))
      .handle(({ ctx }) => ({
        body: {
          requestId: ctx.requestId,
        },
      }));

    expect(true).toBe(true);
  });

  it("supports immutable shared baseProcedure presets", () => {
    const baseProcedure = procedure
      .headers(roleHeaderSchema)
      .meta({
        summary: "Shared base procedure preset",
        tags: ["shared-base-procedure"],
      })
      .use(({ headers }) => ({
        ctx: {
          viewer: {
            role: headers["x-demo-role"] ?? "reader",
          },
        },
      }));

    const listUsersProcedure = baseProcedure.handle(({ ctx }) => {
      const _ctx: {
        viewer: {
          role: "reader" | "editor";
        };
      } = ctx;

      return {
        status: 200 as const,
        body: {
          ok: true as const,
        },
      };
    });

    const getUserProcedure = baseProcedure
      .params(userIdSchema)
      .query(includeDraftsSchema)
      .handle(({ params, query, ctx }) => {
        const _params: { userId: string } = params;
        const _query: { includeDrafts?: "true" | "false" | undefined } = query;
        const _ctx: {
          viewer: {
            role: "reader" | "editor";
          };
        } = ctx;

        return {
          status: 200 as const,
          body: {
            ok: true as const,
            userId: params.userId,
          },
        };
      });

    expectTypeOf(listUsersProcedure.handler).parameters.toExtend<
      [
        {
          ctx: {
            viewer: {
              role: "reader" | "editor";
            };
          };
        },
      ]
    >();

    expectTypeOf(getUserProcedure.handler).parameters.toExtend<
      [
        {
          params: { userId: string };
          query: { includeDrafts?: "true" | "false" | undefined };
          ctx: {
            viewer: {
              role: "reader" | "editor";
            };
          };
        },
      ]
    >();
  });

  it("supports route-bound shared baseProcedure presets", () => {
    const guardedBaseProcedure = procedure
      .forRoute(guardedUserRouteContract)
      .headers(roleHeaderSchema)
      .use(({ headers }) => ({
        ctx: {
          requestId: "guarded",
          viewer: {
            role: headers["x-demo-role"] ?? "reader",
          },
        },
      }));

    const guardedProcedure = guardedBaseProcedure.params(userIdSchema).handle(({ params, ctx }) => {
      const _params: { userId: string } = params;
      const _ctx: {
        requestId: string;
        viewer: {
          role: "reader" | "editor";
        };
      } = ctx;

      return {
        status: 200 as const,
      };
    });

    expectTypeOf(guardedProcedure.handler).parameters.toExtend<
      [
        {
          params: { userId: string };
          ctx: {
            requestId: string;
            viewer: {
              role: "reader" | "editor";
            };
          };
        },
      ]
    >();
  });

  it("requires params before handling bound routes with generated params", () => {
    // @ts-expect-error bound routes with params must declare params(schema) before handle()
    procedure.forRoute(guardedUserRouteContract).handle(({ params }) => ({
      status: 200 as const,
      body: {
        userId: params.userId,
      },
    }));

    expect(true).toBe(true);
  });

  it("rejects params schemas that do not cover generated route params", () => {
    procedure
      .forRoute(guardedUserRouteContract)
      // @ts-expect-error bound route params schema output must cover the generated params contract
      .params(invalidUserIdSchema);

    expect(true).toBe(true);
  });

  it("checks existing params output when binding a route", () => {
    const base = createRouteProcedure({ onError: defaultProcedureOnError });
    // @ts-expect-error Params output must cover the generated contract.
    base.params(z.object({ userId: z.number() })).forRoute(guardedUserRouteContract);
    // @ts-expect-error The forward declaration order must enforce the same coverage.
    base.forRoute(guardedUserRouteContract).params(z.object({ userId: z.number() }));

    // @ts-expect-error Params output must cover the generated contract.
    base.params(z.object({})).forRoute(guardedUserRouteContract);
    // @ts-expect-error The forward declaration order must enforce the same coverage.
    base.forRoute(guardedUserRouteContract).params(z.object({}));

    const transformed = z.object({ userId: z.string().transform(Number) });
    // @ts-expect-error Params output must cover the generated contract.
    base.params(transformed).forRoute(guardedUserRouteContract);
    // @ts-expect-error The forward declaration order must enforce the same coverage.
    base.forRoute(guardedUserRouteContract).params(transformed);

    const union = z.union([z.object({ userId: z.string() }), z.object({ userId: z.number() })]);
    // @ts-expect-error Every union member must cover the generated contract.
    base.params(union).forRoute(guardedUserRouteContract);
    // @ts-expect-error The forward declaration order must enforce the same coverage.
    base.forRoute(guardedUserRouteContract).params(union);

    const built = base
      .params(z.object({ userId: z.string().transform((id) => id.trim()) }))
      .forRoute(guardedUserRouteContract)
      .handle(({ params }) => {
        expectTypeOf(params).toEqualTypeOf<{ userId: string }>();

        return { body: params.userId };
      });
    expectTypeOf(
      built.definition.route.pathname,
    ).toEqualTypeOf<"/api/procedure-guarded/[userId]">();
    built.get();

    const page = createPageProcedure({
      onError: (error): never => {
        throw error;
      },
    });
    page
      .params(z.object({ userId: z.string() }))
      .forRoute(guardedUserRouteContract)
      .page(({ params }) => params.userId);
    page
      .params(z.object({ userId: z.number() }))
      // @ts-expect-error Direct page terminals must also reject incompatible existing params.
      .forRoute(guardedUserRouteContract)
      .page(() => null);

    const optional = {} as ProcedureRouteContract<"/[[...parts]]", { parts?: string[] }>;
    const required = {} as ProcedureRouteContract<"/[...parts]", { parts: string[] }>;
    base.params(z.object({ parts: z.array(z.string()).optional() })).forRoute(optional);
    base.params(z.object({ parts: z.array(z.string()) })).forRoute(required);
  });

  it("accepts interface context params while requiring their validated fields", () => {
    interface SourceContext {
      tenant: string;
    }
    const contract = { pathname: "/photo/[id]", params: {} } as ProcedureRouteContract<
      "/photo/[id]",
      { id: string },
      SourceContext
    >;
    const bound = procedure.forRoute(contract);
    bound.params(z.object({ id: z.string(), tenant: z.string() })).handle(({ params }) => {
      expectTypeOf(params).toEqualTypeOf<{ id: string; tenant: string }>();

      return { body: params };
    });
    // @ts-expect-error The source context is part of the bound page input contract.
    bound.params(z.object({ id: z.string() }));
    const reusable = procedure.params(z.object({ id: z.string() }));
    // @ts-expect-error Source context is required even when params precedes binding.
    reusable.forRoute(contract);
    procedure.params(z.object({ id: z.string(), tenant: z.string() })).forRoute(contract);
    // @ts-expect-error Context fields must still be strings, string arrays, or undefined.
    type InvalidContext = ProcedureRouteContract<"/", {}, { tenant: number }>;
    expectTypeOf<InvalidContext>().toExtend<{ pathname: "/" }>();
  });

  it("keeps middleware reuse focused on immutable builder composition", () => {
    const guardedBaseProcedure = procedure.use(() => undefined);

    const guardedProcedure = guardedBaseProcedure.handle(() => ({
      status: 204 as const,
    }));

    expectTypeOf(guardedProcedure.definition).toExtend<object>();
  });

  it("preserves immutable reuse when middleware is shared across procedures", () => {
    const baseProcedure = procedure.use(() => undefined);
    const publicProcedure = baseProcedure.handle(() => ({
      status: 204 as const,
    }));
    const editorProcedure = baseProcedure.handle(() => ({
      status: 204 as const,
    }));

    expectTypeOf(publicProcedure.definition).toExtend<object>();
    expectTypeOf(editorProcedure.definition).toExtend<object>();
  });

  it("binds each terminal to its HTTP method and metadata", () => {
    const handled = procedure.forRoute(staticPageRouteContract).handle(() => ({ body: "ok" }));
    const options = { onError: defaultProcedureOnError };
    const routes = {
      GET: handled.get(options),
      HEAD: handled.head(options),
      POST: handled.post(options),
      PUT: handled.put(options),
      PATCH: handled.patch(options),
      DELETE: handled.delete(options),
    };

    for (const [method, exports] of Object.entries(routes)) {
      expect(Object.keys(exports)).toEqual([method]);
      expect(getProcedureDefinition(Object.values(exports)[0])?.method).toBe(method);
    }
  });

  it("adds method terminal sugar without changing validated input and output inference", () => {
    const { GET: queryRoute } = procedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .query(includeDraftsSchema)
      .output(z.object({ ok: z.literal(true), userId: z.string(), includeDrafts: z.boolean() }))
      .handle(async ({ params, query, response }) => {
        response.json({
          ok: true,
          // @ts-expect-error The output schema requires userId, not userId2.
          userId2: params.userId,
          includeDrafts: query.includeDrafts === "true",
        });

        return response.json({
          ok: true,
          userId: params.userId,
          includeDrafts: query.includeDrafts === "true",
        });
      })
      .get({
        onError: defaultProcedureOnError,
      });

    type QueryRouteResponse = Awaited<ReturnType<typeof queryRoute>>;
    expectTypeOf<QueryRouteResponse>().toExtend<Response>();

    const { POST: formDataRoute } = procedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .formData(avatarSchema)
      .handle(({ formData }) => ({
        body: {
          avatar: formData.avatar,
        },
      }))
      .post({
        onError: defaultProcedureOnError,
      });

    type FormDataRouteResponse = Awaited<ReturnType<typeof formDataRoute>>;
    expectTypeOf<FormDataRouteResponse>().toExtend<Response>();
  });

  it("exposes validated params and query directly to page renders", () => {
    procedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .query(parsePage)
      .page((context) => {
        const _params: { userId: string } = context.params;
        const _query: { page: number } = context.query;
        const _ctx: Record<never, never> = context.ctx;

        // @ts-expect-error data is only available after handle()
        const _contextData = context.data;
        // @ts-expect-error response helpers are not available in page render context
        const _contextResponse = context.response;

        return null;
      });

    procedure
      .forRoute(staticPageRouteContract)
      .query(parsePage)
      .page(({ query }) => {
        const _query: { page: number } = query;

        return null;
      });

    procedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .query(parsePage)
      .handle(({ params, query }) => ({
        body: {
          userId: params.userId,
          page: query.page,
        },
      }))
      .page(({ data, params, query }) => {
        const _data: { userId: string; page: number } = data;
        const _params: { userId: string } = params;
        const _query: { page: number } = query;

        return null;
      });

    expect(true).toBe(true);
  });

  it("requires params before page on bound routes with generated params", () => {
    procedure
      .forRoute(guardedUserRouteContract)
      // @ts-expect-error bound page routes with params must declare params(schema) before page()
      .page(() => null);

    expect(true).toBe(true);
  });

  it("lets createRouteProcedure({ onError }) make method terminal onError optional", () => {
    const sharedOnError = ((error, { response }) => {
      if (error instanceof Response) {
        return error;
      }

      return response.json(
        {
          source: "shared-route-error" as const,
        },
        {
          status: 500,
        },
      );
    }) satisfies typeof defaultProcedureOnError;
    const appProcedure = createRouteProcedure({
      onError: sharedOnError,
    });

    const { GET: route } = appProcedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .query(includeDraftsSchema)
      .output(z.object({ ok: z.literal(true), userId: z.string(), includeDrafts: z.boolean() }))
      .handle(async ({ params, query, response }) => {
        response.json({
          ok: true,
          // @ts-expect-error The output schema requires userId, not userId2.
          userId2: params.userId,
          includeDrafts: query.includeDrafts === "true",
        });

        return response.json({
          ok: true,
          userId: params.userId,
          includeDrafts: query.includeDrafts === "true",
        });
      })
      .get();

    type RouteResponse = Awaited<ReturnType<typeof route>>;
    type _defaultOnErrorResponseIncluded = ExpectTrue<
      HasJsonVariant<
        RouteResponse,
        {
          source: "shared-route-error";
        }
      >
    >;
    type _defaultOnErrorStatusIncluded = ExpectTrue<HasStatus<RouteResponse, 500>>;
    expectTypeOf<RouteResponse>().toExtend<Response>();
  });

  it("lets route-local onError replace the procedure default onError type", () => {
    const sharedOnError = ((_error, { response }) =>
      response.json(
        {
          source: "shared-route-error" as const,
        },
        {
          status: 500,
        },
      )) satisfies ProcedureOnError;
    const appProcedure = createRouteProcedure({
      onError: sharedOnError,
    });
    const localOnError = ((_error, { response }) =>
      response.json(
        {
          source: "local-route-error" as const,
        },
        {
          status: 409,
        },
      )) satisfies ProcedureOnError;

    const { GET: route } = appProcedure
      .forRoute(staticPageRouteContract)
      .handle(() => ({
        body: {
          ok: true as const,
        },
      }))
      .get({
        onError: localOnError,
      });

    type RouteResponse = Awaited<ReturnType<typeof route>>;
    type _localOnErrorResponseIncluded = ExpectTrue<
      HasResponseVariant<
        RouteResponse,
        {
          source: "local-route-error";
        },
        409
      >
    >;
    expectTypeOf<RouteResponse>().toExtend<Response>();
  });

  it("infers createRouteProcedure default validation error responses for method terminals", () => {
    const appProcedure = createRouteProcedure({
      onError: defaultProcedureOnError,
      onValidationError: ({ response }) =>
        response.json(
          {
            source: "shared-validation" as const,
          },
          {
            status: 422,
          },
        ),
    });

    const { GET: route } = appProcedure
      .forRoute(staticPageRouteContract)
      .query(parsePage)
      .handle(async ({ query }) => ({
        body: query,
      }))
      .get();

    type RouteResponse = Awaited<ReturnType<typeof route>>;
    type SharedValidationResponse = TypedNextResponse<
      {
        source: "shared-validation";
      },
      422,
      "application/json"
    >;
    type _sharedValidationResponseIncluded = ExpectTrue<
      HasJsonVariant<
        RouteResponse,
        {
          source: "shared-validation";
        }
      >
    >;
    type _sharedValidationStatusIncluded = ExpectTrue<HasStatus<RouteResponse, 422>>;
    expectTypeOf<RouteResponse>().toExtend<Response | SharedValidationResponse>();
  });

  it("infers createPageProcedure default validation error results for page", () => {
    const appProcedure = createPageProcedure({
      onError: () => "page-error" as const,
      onValidationError: () => ({
        source: "shared-page-validation" as const,
      }),
    });

    const page = appProcedure
      .forRoute(staticPageRouteContract)
      .query(parsePage)
      .page(() => "rendered" as const);

    type PageResult = Awaited<ReturnType<typeof page>>;
    type _renderResultIncluded = ExpectTrue<HasVariant<PageResult, "rendered">>;
    type _pageErrorResultIncluded = ExpectTrue<HasVariant<PageResult, "page-error">>;
    type _pageValidationResultIncluded = ExpectTrue<
      HasVariant<PageResult, { source: "shared-page-validation" }>
    >;
    expectTypeOf<PageResult>().toExtend<
      "rendered" | "page-error" | { source: "shared-page-validation" }
    >();
  });

  it("switches middleware helpers from defaults adapter intent", () => {
    const routeProcedure = createRouteProcedure({
      onError: defaultProcedureOnError,
    });

    routeProcedure.use((context) => {
      const _response: ResponseHelpers = context.response;

      // @ts-expect-error route procedures should not expose page helpers
      const _contextPage = context.page;

      return undefined;
    });

    const handledRouteProcedure = routeProcedure.handle(() => ({
      status: 204 as const,
    }));

    // @ts-expect-error route defaults should expose method terminals only
    const _handledRouteProcedurePage = handledRouteProcedure.page;

    const pageProcedure = createPageProcedure({
      onError: () => null,
    });

    pageProcedure.use((context) => {
      const _page: {
        redirect: (url: string) => never;
        notFound: () => never;
      } = context.page;

      // @ts-expect-error page procedures should not expose response helpers
      const _contextResponse = context.response;

      return undefined;
    });

    pageProcedure.handle(({ page }) => {
      const _page: {
        redirect: (url: string) => never;
        notFound: () => never;
      } = page;

      return {
        body: {
          ok: true as const,
        },
      };
    });

    pageProcedure.use(
      // @ts-expect-error page middleware should not return raw Response values
      () => new Response("page middleware response"),
    );

    pageProcedure.handle(
      // @ts-expect-error page handlers should not return raw Response values
      () => new Response("page handler response"),
    );

    pageProcedure.handle(() => ({
      // @ts-expect-error page handlers should use page.redirect(), not ProcedureResult redirects
      redirect: "/login",
    }));

    const handledPageProcedure = pageProcedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .handle(() => ({
        body: {
          ok: true as const,
        },
      }));

    // @ts-expect-error page defaults should expose page only
    const _handledPageProcedureGet = handledPageProcedure.get;

    expect(true).toBe(true);
  });

  it("hides terminal methods that do not match the procedure shape from types", () => {
    const routeProcedure = createRouteProcedure({
      onError: defaultProcedureOnError,
    });
    const handledRouteProcedure = routeProcedure.handle(() => ({
      status: 204 as const,
    }));

    // @ts-expect-error route procedure builders should not expose page()
    const _routeProcedurePage = routeProcedure.page;
    // @ts-expect-error route procedures should not expose page()
    const _handledRouteProcedurePage = handledRouteProcedure.page;

    const handledBoundRouteProcedure = routeProcedure
      .forRoute(staticPageRouteContract)
      .handle(() => ({
        status: 204 as const,
      }));

    expectTypeOf(handledBoundRouteProcedure.get).toBeFunction();

    const pageProcedure = createPageProcedure({
      onError: () => null,
    });
    const handledPageProcedure = pageProcedure.handle(() => ({
      body: {
        ok: true as const,
      },
    }));

    expectTypeOf(pageProcedure.forRoute(staticPageRouteContract).page).toBeFunction();
    // @ts-expect-error unbound page procedures should not expose page()
    const _handledPageProcedurePage = handledPageProcedure.page;
    // @ts-expect-error page procedures should not expose method terminals
    const _handledPageProcedureGet = handledPageProcedure.get;

    const handledBoundPageProcedure = pageProcedure
      .forRoute(staticPageRouteContract)
      .handle(() => ({
        body: {
          ok: true as const,
        },
      }));

    expectTypeOf(handledBoundPageProcedure.page).toBeFunction();
    // @ts-expect-error page procedures should not expose method terminals
    const _handledBoundPageProcedureGet = handledBoundPageProcedure.get;

    const formDataProcedure = procedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .formData(avatarSchema)
      .handle(({ formData }) => ({
        body: {
          avatar: formData.avatar,
        },
      }));

    expectTypeOf(formDataProcedure.post).toBeFunction();
    // @ts-expect-error formData procedures should not expose page()
    const _formDataProcedurePage = formDataProcedure.page;
    // @ts-expect-error formData procedures should not expose GET
    const _formDataProcedureGet = formDataProcedure.get;

    expect(true).toBe(true);
  });

  it("keeps route binding and GET body constraints on method terminals", () => {
    const unboundProcedure = procedure.handle(() => ({
      status: 204 as const,
    }));

    // @ts-expect-error get() only accepts route-bound procedures
    unboundProcedure.get({
      onError: defaultProcedureOnError,
    });

    const bareBoundProcedure = procedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .handle(({ params }) => ({
        body: {
          userId: params.userId,
        },
      }));

    // @ts-expect-error bare procedure get still requires onError
    bareBoundProcedure.get();

    const jsonProcedure = procedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .json(titleSchema)
      .handle(({ json }) => ({
        body: json,
      }));

    // @ts-expect-error get should reject json contracts
    jsonProcedure.get({
      onError: defaultProcedureOnError,
    });

    const formDataProcedure = procedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .formData(avatarSchema)
      .handle(({ formData }) => ({
        body: formData,
      }));

    // @ts-expect-error head should reject formData contracts
    formDataProcedure.head({
      onError: defaultProcedureOnError,
    });

    expect(true).toBe(true);
  });

  it("keeps route binding and GET body constraints on route procedure method terminals", () => {
    const appProcedure = createRouteProcedure({
      onError: defaultProcedureOnError,
    });

    const unboundProcedure = appProcedure.handle(() => ({
      status: 204 as const,
    }));

    // @ts-expect-error get() only accepts route-bound procedures
    unboundProcedure.get();

    const jsonProcedure = appProcedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .json(titleSchema)
      .handle(({ json }) => ({
        body: json,
      }));

    // @ts-expect-error get should reject json contracts
    jsonProcedure.get();

    const formDataProcedure = appProcedure
      .forRoute(guardedUserRouteContract)
      .params(userIdSchema)
      .formData(avatarSchema)
      .handle(({ formData }) => ({
        body: formData,
      }));

    // @ts-expect-error head should reject formData contracts
    formDataProcedure.head();

    expect(true).toBe(true);
  });
});
