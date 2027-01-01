import { z } from "zod";

import { appRouteProcedure } from "../../../_rpc/route-procedure";
import { routeContract } from "./route-contract";

const paramsSchema = z.object({
  userId: z.string().min(1),
});

const querySchema = z.object({
  includePosts: z.enum(["true", "false"]).optional(),
});

export const { GET } = appRouteProcedure
  .forRoute(routeContract)
  .meta({
    summary: "Procedure contract route",
    tags: ["procedure-contract"],
  })
  .params(paramsSchema)
  .query(querySchema)
  .output(
    z.object({
      ok: z.literal(true),
      userId: z.string(),
      includePosts: z.boolean(),
      source: z.literal("procedure-contract"),
      requestId: z.string(),
    }),
  )
  .use(async ({ params }) => ({
    ctx: {
      requestId: "procedure-ctx",
      user: { id: params.userId },
    },
  }))
  .use(({ ctx }) => ({ ctx: { user: { name: ctx.user.id } } }))
  .handle(async ({ query, ctx }) => ({
    status: 200,
    body: {
      ok: true as const,
      userId: ctx.user.name,
      includePosts: query.includePosts === "true",
      source: "procedure-contract" as const,
      requestId: ctx.requestId,
    },
  }))
  .get();
