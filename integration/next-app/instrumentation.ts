export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.RPC4NEXT_OPENAPI === "1") {
    const { writeFile } = await import("node:fs/promises");
    const { testRoutes } = await import("@/generated/rpc-test-manifest");
    const { generateDocument } = await import("@/openapi");
    const document = await generateDocument(testRoutes);
    await writeFile(".next/openapi.json", JSON.stringify(document, null, 2) + "\n");
  }
}
