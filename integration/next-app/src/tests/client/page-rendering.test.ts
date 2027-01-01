import { createRpcTestPageClient, createRpcTestPageFileClient } from "rpc4next/client/test";
import { describe, expect, it } from "vitest";

import type { PathStructure } from "../../generated/rpc";
import { testPages } from "../../generated/rpc-test-manifest";

const baseUrl = "http://127.0.0.1:3000";

describe("Test client page rendering", () => {
  const pageClient = createRpcTestPageClient<PathStructure>(testPages, { baseUrl });

  it("renders generated Japanese and space-containing static pages", async () => {
    await expect(pageClient["static-encoding"]["日本語"].$render()).resolves.toMatchObject({
      props: { children: "static-encoding:unicode" },
    });
    await expect(pageClient["static-encoding"]["a b"].$render()).resolves.toMatchObject({
      props: { children: "static-encoding:space" },
    });
  });

  it.each<{ parts: [string, ...string[]] }>([
    { parts: ["a"] },
    { parts: ["a", "b"] },
    { parts: ["a/b"] },
  ])(
    "renders generated catch-all pages with array schema validation: $parts",
    async ({ parts }) => {
      await expect(
        pageClient.patterns["catch-all"].___parts(parts).$render(),
      ).resolves.toMatchObject({
        props: { children: ["catch-all:", parts.join("/")] },
      });
    },
  );

  it.each<{ parts?: string[] }>([{}, { parts: ["a"] }, { parts: ["a", "b"] }, { parts: ["a/b"] }])(
    "renders generated optional catch-all pages with array schema validation: $parts",
    async ({ parts }) => {
      await expect(
        pageClient.patterns["optional-catch-all"]._____parts(parts).$render(),
      ).resolves.toMatchObject({
        props: { children: ["optional-catch-all:", parts?.join("/") ?? "root"] },
      });
    },
  );

  it("renders generated page procedures with request headers and cookies", async () => {
    const result = await pageClient["procedure-page-meta"].$render({
      url: { query: { tab: "comments" } },
      init: {
        headers: {
          "x-page-test-user": "alice",
          cookie: "session=abc",
        },
      },
    });

    expect(result).toMatchObject({
      props: {
        children: "page-meta:alice:abc:comments",
      },
    });
  });

  it("returns the page error result when generated page procedure validation fails", async () => {
    await expect(
      pageClient["procedure-page-meta"].$render({
        url: { query: { tab: "invalid" as unknown as "comments" } },
        init: {
          headers: {
            "x-page-test-user": "alice",
            cookie: "session=abc",
          },
        },
      }),
    ).resolves.toBe("page-helper-error");
  });

  it("renders a selected dynamic page when multiple sources share its URL", async () => {
    const result = await createRpcTestPageFileClient(testPages)
      .page("../../app/photo/[id]/page")
      .$render({ params: { id: "photo-1" } });

    expect(result).toMatchObject({
      props: {
        children: ["photo:", "photo-1"],
      },
    });
  });
});
