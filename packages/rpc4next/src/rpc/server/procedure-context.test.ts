import { NextRequest } from "next/server";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { defaultProcedureOnError } from "./on-error";
import { procedure } from "./procedure";
import type { ProcedureRouteContract } from "./procedure-types";

const routeContract = {
  pathname: "/context",
  params: {},
} as ProcedureRouteContract<"/context", Record<never, never>>;
const props = () => ({ params: Promise.resolve({}) });
const request = () => new NextRequest("http://localhost/context");
const pageOptions = {
  onError: (error: unknown): never => {
    throw error;
  },
};

describe("middleware context composition", () => {
  it.each([false, true])(
    "widens index signatures during conditional field updates (%s)",
    async (replace) => {
      const stringKey = String("user");
      const stringPage = procedure
        .forRoute(routeContract)
        .use((): { ctx: { user: { id: string }; [key: string]: { id: string } } } => ({
          ctx: { user: { id: "old" } },
        }))
        .use(() => (replace ? { ctx: { user: { name: "new" } } } : undefined))
        .page(({ ctx }) => {
          const value = ctx[stringKey];
          expectTypeOf(value).toEqualTypeOf<{ id: string } | { name: string }>();
          const unsafe = () => {
            // @ts-expect-error the index can address the replaced field
            ctx[stringKey].id.toUpperCase();
          };
          void unsafe;

          return "name" in value ? value.name : value.id;
        }, pageOptions);
      await expect(stringPage(props())).resolves.toBe(replace ? "new" : "old");

      const numberKey = Number("0");
      const numberPage = procedure
        .forRoute(routeContract)
        .use((): { ctx: { 0: { id: string }; [key: number]: { id: string } } } => ({
          ctx: { 0: { id: "old" } },
        }))
        .use(() => (replace ? { ctx: { "0": { name: "new" } } } : undefined))
        .page(({ ctx }) => {
          const value = ctx[numberKey];
          expectTypeOf(value).toEqualTypeOf<{ id: string } | { name: string }>();

          return "name" in value ? value.name : value.id;
        }, pageOptions);
      await expect(numberPage(props())).resolves.toBe(replace ? "new" : "old");
    },
  );

  it.each([false, true])("preserves correlations in multi-key extensions (%s)", async (replace) => {
    const page = procedure
      .forRoute(routeContract)
      .use(() => ({ ctx: { kind: "old" as const, user: { id: "old" } } }))
      .use(() => (replace ? { ctx: { kind: "new" as const, user: { name: "new" } } } : undefined))
      .handle(({ ctx }) => ({ body: ctx.kind === "new" ? ctx.user.name : ctx.user.id }))
      .page(({ data }) => data, pageOptions);
    await expect(page(props())).resolves.toBe(replace ? "new" : "old");
  });

  it.each([false, true])(
    "preserves original context variants during single-key updates (%s)",
    async (first) => {
      for (const replace of [false, true]) {
        const page = procedure
          .forRoute(routeContract)
          .use(() =>
            first
              ? { ctx: { kind: "first" as const, user: { id: "first" as const } } }
              : { ctx: { kind: "second" as const, user: { id: "second" as const } } },
          )
          .use(() => (replace ? { ctx: { user: { name: "new" } } } : undefined))
          .handle(({ ctx }) => {
            if (ctx.kind === "first") {
              if ("id" in ctx.user) {
                expectTypeOf(ctx.user.id).toEqualTypeOf<"first">();

                return { body: ctx.user.id };
              }

              return { body: ctx.user.name };
            }
            if ("id" in ctx.user) {
              expectTypeOf(ctx.user.id).toEqualTypeOf<"second">();

              return { body: ctx.user.id };
            }

            return { body: ctx.user.name };
          })
          .page(({ data }) => data, pageOptions);
        await expect(page(props())).resolves.toBe(replace ? "new" : first ? "first" : "second");
      }
    },
  );

  it("keeps dynamic numeric indexing and widens it for numeric aliases", async () => {
    const key: number = Number("0");
    const values: Record<number, { id: string }> = { 0: { id: "old" } };
    const builder = procedure.forRoute(routeContract).use(() => ({ ctx: values }));
    const unchanged = builder.page(({ ctx }) => ctx[key].id, pageOptions);
    await expect(unchanged(props())).resolves.toBe("old");

    const { GET } = builder
      .use(() => ({ ctx: { "0": { name: "new" } } }))
      .handle(({ ctx }) => {
        expectTypeOf(ctx[key]).toEqualTypeOf<{ id: string } | { name: string }>();
        expectTypeOf(ctx[0]).toEqualTypeOf<{ name: string }>();
        const unsafe = () => {
          // @ts-expect-error dynamic numeric access may hit the replaced value
          ctx[key].id.toUpperCase();
        };
        void unsafe;

        return { body: ctx[0].name };
      })
      .get({ onError: defaultProcedureOnError });
    await expect((await GET(request(), props())).text()).resolves.toBe("new");

    const distinct = builder
      .use(() => ({ ctx: { "01": { name: "separate" } } }))
      .page(({ ctx }) => `${ctx[key].id}:${ctx["01"].name}`, pageOptions);
    await expect(distinct(props())).resolves.toBe("old:separate");
  });

  it.each([false, true])(
    "retains existing values under numeric index extensions (%s)",
    async (replace) => {
      const page = procedure
        .forRoute(routeContract)
        .use(() => ({ ctx: { "0": { id: "old" } } }))
        .use((): { ctx: Record<number, { name: string }> } => ({
          ctx: replace ? { 0: { name: "new" } } : {},
        }))
        .page(({ ctx }) => {
          expectTypeOf(ctx[0]).toEqualTypeOf<{ id: string } | { name: string }>();

          return "name" in ctx[0] ? ctx[0].name : ctx[0].id;
        }, pageOptions);
      await expect(page(props())).resolves.toBe(replace ? "new" : "old");
    },
  );

  it("preserves required properties alongside index signatures", async () => {
    const { GET } = procedure
      .forRoute(routeContract)
      .use(() => ({ ctx: { user: { id: "old" }, trace: "retained" } }))
      .use((): { ctx: { user: { name: string }; [key: string]: unknown } } => ({
        ctx: { user: { name: "new" } },
      }))
      .handle(({ ctx }) => {
        expectTypeOf(ctx.user).toEqualTypeOf<{ name: string }>();

        return { body: ctx.user.name };
      })
      .get({ onError: defaultProcedureOnError });
    await expect((await GET(request(), props())).text()).resolves.toBe("new");

    const page = procedure
      .forRoute(routeContract)
      .use((): { ctx: { user: { id: string }; [key: string]: unknown } } => ({
        ctx: { user: { id: "old" } },
      }))
      .use(() => ({ ctx: { trace: "added" } }))
      .page(({ ctx }) => {
        expectTypeOf(ctx.user).toEqualTypeOf<{ id: string }>();

        return `${ctx.user.id}:${ctx.trace}`;
      }, pageOptions);
    await expect(page(props())).resolves.toBe("old:added");
  });

  it.each([false, true])("retains conditional enrichment branches (%s)", async (enrich) => {
    const page = procedure
      .forRoute(routeContract)
      .use(() => ({ ctx: { user: { id: "old" } } }))
      .use(() => (enrich ? { ctx: { user: { id: "old", name: "new" } } } : undefined))
      .handle(({ ctx }) => ({
        body: "name" in ctx.user ? ctx.user.name.toUpperCase() : ctx.user.id,
      }))
      .page(({ data }) => data, pageOptions);
    await expect(page(props())).resolves.toBe(enrich ? "NEW" : "old");
  });

  it("replaces numeric keys and their string equivalents in either order", async () => {
    const { GET } = procedure
      .forRoute(routeContract)
      .use(() => ({ ctx: { 0: { id: "old" }, trace: "retained" } }))
      .use(() => ({ ctx: { "0": { name: "new" } } }))
      .handle(({ ctx }) => {
        expectTypeOf(ctx[0]).toEqualTypeOf<{ name: string }>();
        const unsafe = () => {
          // @ts-expect-error numeric and string aliases address the same replaced value
          ctx[0].id.toUpperCase();
        };
        void unsafe;

        return { body: { user: ctx[0], trace: ctx.trace } };
      })
      .get({ onError: defaultProcedureOnError });
    await expect((await GET(request(), props())).json()).resolves.toEqual({
      user: { name: "new" },
      trace: "retained",
    });

    const page = procedure
      .forRoute(routeContract)
      .use(() => ({ ctx: { "0": { id: "old" }, trace: "retained" } }))
      .use(() => ({ ctx: { 0: { name: "new" } } }))
      .page(({ ctx }) => {
        expectTypeOf(ctx["0"]).toEqualTypeOf<{ name: string }>();
        const unsafe = () => {
          // @ts-expect-error string and numeric aliases address the same replaced value
          ctx["0"].id.toUpperCase();
        };
        void unsafe;

        return { user: ctx["0"], trace: ctx.trace };
      }, pageOptions);
    await expect(page(props())).resolves.toEqual({ user: { name: "new" }, trace: "retained" });
  });

  it.each([false, true])("replaces nested and scalar values (async: %s)", async (isAsync) => {
    const extension = () => ({ ctx: { user: { name: "new" }, revision: "updated" } });
    const handled = procedure
      .forRoute(routeContract)
      .use(() => ({ ctx: { user: { id: "old" }, trace: "retained", revision: 1 } }))
      .use(isAsync ? async () => extension() : extension)
      .use(({ ctx }) => {
        expectTypeOf(ctx.user).toEqualTypeOf<{ name: string }>();
        expectTypeOf(ctx.revision).toEqualTypeOf<string>();
        const unsafe = () => {
          // @ts-expect-error the whole user value was replaced
          ctx.user.id.toUpperCase();
        };
        void unsafe;
        expect(ctx).toEqual({ user: { name: "new" }, trace: "retained", revision: "updated" });

        return undefined;
      })
      .handle(({ ctx }) => ({ body: ctx }));
    const { GET } = handled.get({ onError: defaultProcedureOnError });
    const response = await GET(request(), props());
    const expected = { user: { name: "new" }, trace: "retained", revision: "updated" };
    await expect(response.json()).resolves.toEqual(expected);
    const page = handled.page(({ data, ctx }) => {
      expectTypeOf(ctx.user).toEqualTypeOf<{ name: string }>();
      expect(ctx).toEqual(expected);

      return data;
    }, pageOptions);
    await expect(page(props())).resolves.toEqual(expected);
  });

  it("preserves nested properties when middleware explicitly spreads them", async () => {
    const handled = procedure
      .forRoute(routeContract)
      .use(() => ({ ctx: { user: { id: "old" }, trace: "retained" } }))
      .use(({ ctx }) => ({ ctx: { user: { ...ctx.user, name: "new" } } }))
      .handle(({ ctx }) => {
        expectTypeOf(ctx.user).toEqualTypeOf<{ id: string; name: string }>();

        return { body: ctx };
      });
    const { GET } = handled.get({ onError: defaultProcedureOnError });
    await expect((await GET(request(), props())).json()).resolves.toEqual({
      user: { id: "old", name: "new" },
      trace: "retained",
    });
  });

  it.each(["replace", "undefined", "empty"] as const)(
    "retains conditional continuing contexts (%s)",
    async (mode) => {
      const handled = procedure
        .forRoute(routeContract)
        .use(() => ({ ctx: { user: { id: "old" }, trace: "retained" } }))
        .use(
          ():
            | { ctx: { user: { name: string }; added: boolean } }
            | Record<never, never>
            | undefined =>
            mode === "replace"
              ? { ctx: { user: { name: "new" }, added: true } }
              : mode === "empty"
                ? {}
                : undefined,
        )
        .handle(({ ctx }) => {
          const unsafe = () => {
            // @ts-expect-error the replacement may remove id
            ctx.user.id.toUpperCase();
            // @ts-expect-error the middleware may preserve the original user
            ctx.user.name.toUpperCase();
            // @ts-expect-error this key is only added on one continuing path
            void ctx.added;
          };
          void unsafe;
          expectTypeOf(ctx.trace).toEqualTypeOf<string>();

          return { body: "name" in ctx.user ? ctx.user.name : ctx.user.id };
        });
      const page = handled.page(({ data }) => data, pageOptions);
      await expect(page(props())).resolves.toBe(mode === "replace" ? "new" : "old");
    },
  );

  it.each(["replace", "omit", "undefined"] as const)("models optional keys (%s)", async (mode) => {
    const handled = procedure
      .forRoute(routeContract)
      .use(() => ({ ctx: { user: { id: "old" }, trace: "retained" } }))
      .use((): { ctx: { user?: { name: string }; note?: string } } => ({
        ctx:
          mode === "replace"
            ? { user: { name: "new" } }
            : mode === "omit"
              ? {}
              : { user: undefined },
      }))
      .handle(({ ctx }) => {
        expectTypeOf(ctx.user).toEqualTypeOf<{ id: string } | { name: string } | undefined>();
        expectTypeOf(ctx.note).toEqualTypeOf<string | undefined>();
        const unsafe = () => {
          // @ts-expect-error optional replacement does not guarantee the original user
          ctx.user.id.toUpperCase();
        };
        void unsafe;

        return { body: ctx.user ?? null };
      });
    const { GET } = handled.get({ onError: defaultProcedureOnError });
    await expect((await GET(request(), props())).json()).resolves.toEqual(
      mode === "replace" ? { name: "new" } : mode === "omit" ? { id: "old" } : null,
    );
  });

  it.each([false, true])(
    "preserves discriminated unions through later middleware (%s)",
    async (first) => {
      const handled = procedure
        .forRoute(routeContract)
        .use(
          ():
            | { ctx: { kind: "first"; first: string } }
            | { ctx: { kind: "second"; second: number } } =>
            first
              ? { ctx: { kind: "first", first: "old" } }
              : { ctx: { kind: "second", second: 42 } },
        )
        .use(() => ({ ctx: { trace: "retained" } }))
        .handle(({ ctx }) => ({
          body: {
            value: ctx.kind === "first" ? ctx.first.toUpperCase() : ctx.second.toFixed(),
            trace: ctx.trace,
          },
        }));
      const page = handled.page(({ data }) => data, pageOptions);
      await expect(page(props())).resolves.toEqual({
        value: first ? "OLD" : "42",
        trace: "retained",
      });
    },
  );

  it.each([false, true])(
    "excludes response branches from the handler context (denied: %s)",
    async (denied) => {
      const handler = vi.fn<(name: string) => void>();
      const { GET } = procedure
        .forRoute(routeContract)
        .use(() => ({ ctx: { user: { id: "old" } } }))
        .use(({ response }) =>
          denied ? response.error("FORBIDDEN") : { ctx: { user: { name: "new" } } },
        )
        .handle(({ ctx }) => {
          expectTypeOf(ctx.user).toEqualTypeOf<{ name: string }>();
          handler(ctx.user.name);

          return { body: ctx.user.name };
        })
        .get({ onError: defaultProcedureOnError });
      const response = await GET(request(), props());
      expect(response.status).toBe(denied ? 403 : 200);
      expect(handler).toHaveBeenCalledTimes(denied ? 0 : 1);
    },
  );

  it.each([false, true])(
    "keeps Page exit contexts before later replacements (cached: %s)",
    async (cached) => {
      const builder = procedure
        .forRoute(routeContract)
        .use(() => ({ ctx: { user: { id: "old" }, trace: "retained" } }))
        .use(() => (cached ? { body: "cached", ctx: { ignored: true } } : undefined))
        .use(() => ({ ctx: { user: { name: "new" } } }));
      const handledPage = builder
        .handle(({ ctx }) => ({ body: ctx.user.name }))
        .page(({ data, ctx }) => {
          const unsafe = () => {
            // @ts-expect-error early exits preserve the original user
            ctx.user.name.toUpperCase();
            // @ts-expect-error later middleware replaces user on normal completion
            ctx.user.id.toUpperCase();
            // @ts-expect-error terminal result context extensions are not applied
            void ctx.ignored;
          };
          void unsafe;

          return { data, user: ctx.user, trace: ctx.trace };
        }, pageOptions);
      await expect(handledPage(props())).resolves.toEqual({
        data: cached ? "cached" : "new",
        user: cached ? { id: "old" } : { name: "new" },
        trace: "retained",
      });
      const page = builder.page(({ ctx }) => {
        const unsafe = () => {
          // @ts-expect-error middleware-only renderers also include both paths
          ctx.user.id.toUpperCase();
        };
        void unsafe;

        return ctx.user;
      }, pageOptions);
      await expect(page(props())).resolves.toEqual(cached ? { id: "old" } : { name: "new" });
    },
  );

  it.each([false, true])(
    "combines conditional callbacks before checking exits (%s)",
    async (cached) => {
      const handled = procedure
        .forRoute(routeContract)
        .use(() => ({ ctx: { user: { id: "old" } } }))
        .use(cached ? () => ({ body: "cached" }) : async () => ({ ctx: { user: { name: "new" } } }))
        .handle(({ ctx }) => {
          expectTypeOf(ctx.user).toEqualTypeOf<{ name: string }>();

          return { body: ctx.user.name };
        });
      const page = handled.page(({ data }) => data, pageOptions);
      await expect(page(props())).resolves.toBe(cached ? "cached" : "new");
      const { GET } = handled.get({ onError: defaultProcedureOnError });
      await expect((await GET(request(), props())).text()).resolves.toBe(cached ? "cached" : "new");
    },
  );

  it.each([false, true])(
    "applies ctx only on nonterminal object branches (%s)",
    async (terminal) => {
      const builder = procedure
        .forRoute(routeContract)
        .use(() => ({ ctx: { user: { id: "old" } } }))
        .use(() =>
          terminal
            ? { body: "cached", ctx: { user: { ignored: true } } }
            : { ctx: { user: { name: "new" } } },
        );
      const page = builder
        .handle(({ ctx }) => {
          expectTypeOf(ctx.user.name).toEqualTypeOf<string>();
          expectTypeOf(ctx.user.ignored).toEqualTypeOf<undefined>();

          return { body: ctx.user.name };
        })
        .page(({ ctx }) => ("name" in ctx.user ? ctx.user.name : ctx.user.id), pageOptions);
      await expect(page(props())).resolves.toBe(terminal ? "old" : "new");
    },
  );
});
