# rpc4next in a Next.js app

Follow these examples through a real App Router project. To change the fixture or run its regression tests, see [Testing the Next.js integration](./TESTING.md).

## From a route to a typed response

1. **Read a user.** [GET /api/users/[userId]](./app/api/users/%5BuserId%5D/route.ts) takes `userId` from the path and `includePosts` from the query. Follow the chain from `.forRoute(routeContract)` through validation to `.handle(...).get()`. In the [interactive walkthrough](./app/_components/rpc-walkthrough.tsx), toggle **Include posts** to preview the URL with `$url()`. Select **Load user** to send the same query with `$get()`.
2. **Create a post.** [POST /api/posts](./app/api/posts/route.ts) uses `.json(...)` to validate the title and `.output(...)` to check the response body before returning status 201. Select **Create post** with an empty title to see a 400 validation error. Enter a title and try again. The example returns the title without saving it. [Explicit output](./app/api/explicit-output/route.ts) shows the same check with `response.json(...)`.
3. **Handle the response.** Follow the [user procedure](./app/api/procedure-contract/%5BuserId%5D/route.ts) into the [response handling page](<./app/(examples)/response-handling/page.tsx>). Check `response.ok` before calling `response.json()` so TypeScript knows when the body contains a user. The same page shows how to distinguish errors by status and code.

For a new typed route, reuse [appRouteProcedure](./app/_rpc/route-procedure.ts) and import the generated `routeContract` beside the route. The [client](./src/lib/rpc-client.ts) uses the generated `PathStructure`. Both generated files update together.

## Run the examples

From the repository root, run the following commands and open [the home page](http://localhost:3000).

```bash
bun install
bun run build
bun run integration:next-app:generate
bun run integration:next-app:dev
```

Server-side requests use [`RPC_ORIGIN`](./src/lib/server-rpc-origin.ts), which defaults to `http://127.0.0.1:3000`. Set it to the app's trusted origin when using another host or port.

## Find an example by task

| Task                                                   | Start here                                                                                                                                                      |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read headers and cookies with JSON or accept an upload | [JSON and metadata](./app/api/procedure-submit/route.ts) · [Form data](./app/api/procedure-form-data/route.ts)                                                  |
| Share authorization checks                             | [Guarded preset](./app/_rpc/guarded-route-procedure.ts) · [Route using the preset](./app/api/procedure-guarded/%5BuserId%5D/route.ts)                           |
| Render validated page input or load data first         | [Search](./app/patterns/search/page.tsx) · [Photo](./app/photo/%5Bid%5D/page.tsx)                                                                               |
| Customize error handling                               | [Shared errors](./app/_rpc/errors.ts) · [Route override](./app/api/error-demo/route.ts) · [Validation override](./app/api/procedure-validation-branch/route.ts) |
| Use an existing Next.js handler                        | [NextResponse.json](./app/api/next-native/%5BitemId%5D/route.ts) · [Response.json](./app/api/next-native-response/route.ts)                                     |

## Adapt the examples

### Share checks across routes

The `rpc4next init` layout puts reusable procedures in the private `app/_rpc` folder. Start with `appRouteProcedure`. For a group of protected routes, define a shared preset that declares its inputs before using them.

The [guarded preset](./app/_rpc/guarded-route-procedure.ts) chains `.headers(schema).use(...)` so middleware receives typed headers. It returns `{ ctx: ... }` to pass the viewer, organization and trace ID to later checks and the handler. The demo headers simulate a viewer. Use your application's authentication mechanism to identify real users.

The upload example validates file size, file type, display name and tags after parsing. Enforce total request size limits before parsing at the runtime or hosting layer.

### Handle known errors

The [error catalog](./app/_rpc/errors.ts) defines application errors with `defineRpcErrors(...)`. Return `response.error(...)` to preserve the status, code and details in the generated client type. The shared `onError` handles unexpected exceptions. By default, input validation returns `BAD_REQUEST` and failed output validation returns `INTERNAL_SERVER_ERROR`. The [custom validation handler](./app/api/procedure-validation-branch/route.ts) returns HTTP 422 for an invalid page number.

On the [response handling page](<./app/(examples)/response-handling/page.tsx>), the same guarded endpoint can return a user, deny access or require a plan upgrade. Check `response.status` for 403 before reading `error.details.reason`, or use `error.code` to identify `PLAN_REQUIRED`. Reading the body before narrowing the response gives you a union of possible payloads.

### Render a page

Use [appPageProcedure](./app/_rpc/page-procedure.ts) and finish with `.page(...)`.

- The [search page](./app/patterns/search/page.tsx) renders validated query input directly. Its schema also determines the arguments to `$url({ query })`.
- The [photo page](./app/photo/%5Bid%5D/page.tsx) prepares and validates data before rendering. The `body` from `.handle(...)` becomes `data` in `.page(...)`.
- The [page metadata example](<./app/(examples)/procedure-page-meta/page.tsx>) validates a query, a request header and a session cookie before rendering. The [page test](./src/tests/routing/parallel-page-files.test.ts) supplies a dummy session value so it can check the rendered output. Never display a real session cookie.
- The [interactive page](./app/patterns/client-page/page.tsx) keeps `.page(...)` on the server and passes serializable data to a client component.
- For navigation, use `return page.redirect(...)` or `return page.notFound()` to make the end of that branch explicit.

### Keep an existing Next.js route

The [native handler](./app/api/next-native/%5BitemId%5D/route.ts) and [native page](./app/patterns/native-query/page.tsx) export a `Query` type. The page receives promised `searchParams`. The generated client can target both entries, though a plain `Response.json(...)` gives it a broader response type than a typed procedure.
