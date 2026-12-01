import { appPageProcedure } from "../../_rpc/page-procedure";
import { routeContract } from "./route-contract";
import { searchQuerySchema } from "./schemas";

export default appPageProcedure
  .forRoute(routeContract)
  .query(searchQuerySchema)
  .use(({ query }) => ({ ctx: { search: { raw: query.q } } }))
  .use(({ ctx }) => ({ ctx: { search: { text: ctx.search.raw ?? "none" } } }))
  .page(({ ctx }) => <div>search:{ctx.search.text}</div>);
