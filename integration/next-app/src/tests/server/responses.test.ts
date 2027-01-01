import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

describe("Procedure responses and native Next.js handlers", () => {
  it("serves a plain Next.js route handler through the generated RPC shape", async () => {
    const { GET: nativeNextGet } = await import("../../../app/api/next-native/route");
    const response = await nativeNextGet();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      ok: true,
      mode: "native-next",
    });
  });

  it("serves a procedure route with a validated output contract", async () => {
    const { GET: explicitOutputGet } = await import("../../../app/api/explicit-output/route");
    const response = await explicitOutputGet(
      new NextRequest("http://127.0.0.1:3000/api/explicit-output"),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      ok: true,
      source: "explicit-output",
    });
  });

  it("serves a procedure route with explicit contract metadata/output", async () => {
    const { GET: contractRouteGet } = await import("../../../app/api/contract-route/route");
    const response = await contractRouteGet(
      new NextRequest("http://127.0.0.1:3000/api/contract-route"),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      ok: true,
      source: "contract-route",
    });
  });

  it("serves a procedure-based route using response.text(...)", async () => {
    const { GET: procedureResponseTextGet } =
      await import("../../../app/api/procedure-response-text/route");
    const response = await procedureResponseTextGet(
      new NextRequest("http://127.0.0.1:3000/api/procedure-response-text?name=server-test"),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/plain");
    await expect(response.text()).resolves.toBe("procedure-response-text:server-test");
  });

  it("serves a procedure-based file download route", async () => {
    const { GET: procedureFileDownloadGet } =
      await import("../../../app/api/procedure-file-download/route");
    const response = await procedureFileDownloadGet(
      new NextRequest("http://127.0.0.1:3000/api/procedure-file-download"),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.headers.get("content-disposition")).toBe(`attachment; filename="users.csv"`);
    await expect(response.text()).resolves.toBe("id,name\n1,Ada");
  });

  it("serves a procedure-based route using response.redirect(...)", async () => {
    const { GET: procedureResponseRedirectGet } =
      await import("../../../app/api/procedure-response-redirect/route");
    const response = await procedureResponseRedirectGet(
      new NextRequest("http://127.0.0.1:3000/api/procedure-response-redirect"),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://127.0.0.1:3000/feed");
  });

  it("serves a plain Next.js dynamic route handler with params and query", async () => {
    const { GET: nativeDynamicGet } = await import("../../../app/api/next-native/[itemId]/route");
    const response = await nativeDynamicGet(
      new NextRequest("http://127.0.0.1:3000/api/next-native/native-item?filter=recent"),
      { params: Promise.resolve({ itemId: "native-item" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      ok: true,
      itemId: "native-item",
      filter: "recent",
    });
  });

  it("serves a plain Response.json route handler", async () => {
    const { GET: nativeResponseGet } = await import("../../../app/api/next-native-response/route");
    const response = await nativeResponseGet();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      ok: true,
      source: "response-json",
    });
  });

  it("returns redirect responses from integration routes", async () => {
    const { GET: redirectGet } = await import("../../../app/api/redirect-me/route");
    const response = await redirectGet(new NextRequest("http://127.0.0.1:3000/api/redirect-me"), {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://127.0.0.1:3000/feed");
  });
});
