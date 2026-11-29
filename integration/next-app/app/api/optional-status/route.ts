import { procedure } from "rpc4next/server";
import { z } from "zod";

import { routeContract } from "./route-contract";

export const { GET } = procedure
  .forRoute(routeContract)
  .output(z.object({ ok: z.boolean() }))
  .handle(({ request, response }) => {
    const status = request.headers.has("x-teapot") ? (418 as const) : undefined;

    return response.json({ ok: true }, status);
  })
  .get({ onError: (_error, { response }) => response.json({ error: true }, 500) });
