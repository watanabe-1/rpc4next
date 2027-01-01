export async function register() {
  const output = process.env.RPC4NEXT_OPENAPI_OUTPUT;
  if (process.env.NEXT_RUNTIME === "nodejs" && output) {
    const { writeFile } = await import("node:fs/promises");
    const { generateDocument } = await import("@/openapi");
    await writeFile(output, JSON.stringify(await generateDocument()));
  }
}
