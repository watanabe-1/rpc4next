import { describe, expectTypeOf, it } from "vitest";

import type { PathStructure } from "../../generated/rpc";

type HasPath<T, TKeys extends readonly PropertyKey[]> = TKeys extends readonly [
  infer THead extends PropertyKey,
  ...infer TTail extends readonly PropertyKey[],
]
  ? THead extends keyof T
    ? HasPath<T[THead], TTail>
    : false
  : true;

describe("Generated public paths", () => {
  it("includes dynamic segments, grouped routes and pages", () => {
    expectTypeOf<
      HasPath<PathStructure, ["patterns", "dynamic", "_category"]>
    >().toEqualTypeOf<true>();
    expectTypeOf<
      HasPath<PathStructure, ["patterns", "dynamic", "_category", "_item"]>
    >().toEqualTypeOf<true>();
    expectTypeOf<
      HasPath<PathStructure, ["patterns", "catch-all", "___parts"]>
    >().toEqualTypeOf<true>();
    expectTypeOf<
      HasPath<PathStructure, ["patterns", "optional-catch-all", "_____parts"]>
    >().toEqualTypeOf<true>();
    expectTypeOf<HasPath<PathStructure, ["patterns", "reports"]>>().toEqualTypeOf<true>();
    expectTypeOf<HasPath<PathStructure, ["patterns", "search"]>>().toEqualTypeOf<true>();
    expectTypeOf<HasPath<PathStructure, ["patterns", "native-query"]>>().toEqualTypeOf<true>();
    expectTypeOf<HasPath<PathStructure, ["patterns", "inferred-query"]>>().toEqualTypeOf<true>();
    expectTypeOf<HasPath<PathStructure, ["patterns", "client-page"]>>().toEqualTypeOf<true>();
    expectTypeOf<
      HasPath<PathStructure, ["photo", "_id", "comments", "_commentId"]>
    >().toEqualTypeOf<true>();
  });

  it("excludes slots, intercepting branches and private folders", () => {
    expectTypeOf<
      HasPath<PathStructure, ["patterns", "parallel", "@analytics"]>
    >().toEqualTypeOf<false>();
    expectTypeOf<
      HasPath<PathStructure, ["patterns", "parallel", "@team"]>
    >().toEqualTypeOf<false>();
    expectTypeOf<HasPath<PathStructure, ["feed", "@modal"]>>().toEqualTypeOf<false>();
    expectTypeOf<HasPath<PathStructure, ["feed", "@drilldown"]>>().toEqualTypeOf<false>();
    expectTypeOf<
      HasPath<PathStructure, ["patterns", "_private", "ignored"]>
    >().toEqualTypeOf<false>();
  });

  it("preserves public slot pages and encoded segments", () => {
    expectTypeOf<HasPath<PathStructure, ["patterns", "parallel", "views"]>>().toEqualTypeOf<true>();
    expectTypeOf<
      HasPath<PathStructure, ["patterns", "parallel", "members"]>
    >().toEqualTypeOf<true>();
    expectTypeOf<HasPath<PathStructure, ["patterns", "%5Fescaped"]>>().toEqualTypeOf<true>();
    expectTypeOf<HasPath<PathStructure, ["patterns", "%E3%81%ZZ"]>>().toEqualTypeOf<true>();
  });

  it("keeps example and fixture pages at their original URLs", () => {
    expectTypeOf<HasPath<PathStructure, ["response-handling"]>>().toEqualTypeOf<true>();
    expectTypeOf<HasPath<PathStructure, ["procedure-examples"]>>().toEqualTypeOf<true>();
    expectTypeOf<HasPath<PathStructure, ["(examples)"]>>().toEqualTypeOf<false>();
    expectTypeOf<HasPath<PathStructure, ["(fixtures)"]>>().toEqualTypeOf<false>();
  });
});
