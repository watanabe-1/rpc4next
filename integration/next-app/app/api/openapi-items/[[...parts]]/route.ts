import { z } from "zod";

import { appRouteProcedure } from "../../../_rpc/route-procedure";
import { routeContract } from "./route-contract";

const items = appRouteProcedure
  .forRoute(routeContract)
  .params(z.object({ parts: z.array(z.string()).optional() }));
const payload = z.object({
  items: z.array(z.object({ price: z.number(), quantity: z.number().int() })),
});
const save = items
  .json(payload)
  .output(payload)
  .handle(({ json, response }) => response.json(json));

export const { PUT } = save.put();
export const { PATCH } = save.patch();
export const { DELETE } = items
  .output(z.object({ removed: z.array(z.string()) }))
  .handle(({ params, response }) => response.json({ removed: params.parts ?? [] }))
  .delete();
