// Run with bun run bun-tests/test-client.bench.ts after building the workspace.
import type { RpcEndpoint, RpcGeneratedPathStructure } from "rpc4next/client/generated";
import { createRpcTestPageClient, type RpcTestPage } from "rpc4next/client/test";

type Paths = RpcGeneratedPathStructure<{
  api: Record<`item${number}`, { _id: RpcEndpoint }> & { _id: Record<string, RpcEndpoint> };
}>;

const measure = async (count: number, prefix: "distinct" | "shared") => {
  const pages = Array.from({ length: count }, (_, index): RpcTestPage => ({
    pathname: prefix === "distinct" ? `/api/item${index}/[id]` : `/api/[id]/item${index}`,
    load: async () => ({
      default: async ({ params }) => `${index}/${String((await params).id)}`,
    }),
  }));
  const client = createRpcTestPageClient<Paths>(pages);
  const batch = async (size: number) => {
    const start = performance.now();
    for (let i = 0; i < size; i++) {
      const index = (i * 37) % count;
      const result =
        prefix === "distinct"
          ? await client.api[`item${index}`]._id(i).$render()
          : await client.api._id(i)[`item${index}`].$render();
      if (result !== `${index}/${i}`) throw new Error("Incorrect page or parameter");
    }

    return ((performance.now() - start) * 1000) / size;
  };

  await batch(Math.max(200, count));
  const samples = [];
  for (let i = 0; i < 7; i++) samples.push(await batch(1000));
  samples.sort((a, b) => a - b);
  console.log(
    `${count} pages, ${prefix} prefix: ${samples[3].toFixed(2)} us/render (median of 7 batches)`,
  );
};

for (const count of [10, 100, 1000]) await measure(count, "distinct");
await measure(1000, "shared");
