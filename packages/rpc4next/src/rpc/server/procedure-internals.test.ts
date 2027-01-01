import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import { procedure } from "./procedure";
import { getProcedureSteps, withProcedureStep } from "./procedure-internals";
import type { ProcedureInputTarget } from "./procedure-types";

describe("procedure execution order", () => {
  const schema = z.unknown();
  const common = { cookies: schema, headers: schema, query: schema, params: schema };
  const bodies = ["json", "formData"] as const;

  it.each(bodies)("restores the default order for unrecorded %s inputs", (body) => {
    type Targets = keyof typeof common | (typeof bodies)[number];
    expectTypeOf<Targets>().toEqualTypeOf<ProcedureInputTarget>();
    expectTypeOf<Exclude<Targets, keyof typeof procedure>>().toBeNever();

    const input = { contracts: { ...common, [body]: schema } };
    expect(getProcedureSteps({ input }, 1)).toEqual([
      { target: "params" },
      { target: "query" },
      { target: body },
      { target: "headers" },
      { target: "cookies" },
      { middleware: 0 },
    ]);
  });

  it("preserves declared order and appends only missing steps without mutating the builder", () => {
    const base = withProcedureStep({ input: { contracts: common } }, { middleware: 0 });
    const branch = withProcedureStep(base, { target: "cookies" });

    expect(getProcedureSteps(branch, 2)).toEqual([
      { middleware: 0 },
      { target: "cookies" },
      { target: "params" },
      { target: "query" },
      { target: "headers" },
      { middleware: 1 },
    ]);
    expect(getProcedureSteps(base, 1)).toEqual([
      { middleware: 0 },
      { target: "params" },
      { target: "query" },
      { target: "headers" },
      { target: "cookies" },
    ]);
  });
});
