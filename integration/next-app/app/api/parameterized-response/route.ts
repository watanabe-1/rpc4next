import { appRouteProcedure } from "../../_rpc/route-procedure";
import { routeContract } from "./route-contract";

export const { GET } = appRouteProcedure
  .forRoute(routeContract)
  .handle(({ response }) =>
    response.body('{"ok":true}', {
      headers: { "Content-Type": "application/json; charset=utf-8" },
    }),
  )
  .get({});
