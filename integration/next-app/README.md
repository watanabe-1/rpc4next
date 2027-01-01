# rpc4next in a Next.js app

Try the [quick start](../../README.md#quick-start) in a working App Router project. The routes and configuration are already in this checkout. See [Testing the Next.js integration](./TESTING.md) for regression tests and fixture maintenance.

## Run the examples

From the repository root, install the dependencies, build the workspace packages, generate the RPC types and start Next.js.

```bash
bun install
bun run build
bun run integration:next-app:generate
bun run integration:next-app:dev
```

## From a route to a typed response

Open [the home page](http://127.0.0.1:3000) and try the [interactive walkthrough](./app/_components/rpc-walkthrough.tsx).

1. **Read a user.** Select **Load user**. Expect `200 OK · demo-user · includePosts=true`. Clear **Include posts** to preview the new URL with `$url()`. Select **Load user** again to send the query with `$get()`. The [GET handler](./app/api/users/%5BuserId%5D/route.ts) reads `userId` from the path and `includePosts` from the query.
2. **Trigger a validation error.** Leave **Post title** blank and select **Create post**. The [POST handler](./app/api/posts/route.ts) validates the JSON with `.json(...)`. The browser checks `response.ok` before reading the body and displays `400 BAD_REQUEST: Enter a post title.`.
3. **Retry with valid input.** Enter `My first post` and select **Create post** again. Expect `201 Created · My first post`. The handler checks the response with `.output(...)` and returns the title without saving it.
4. **Explore other errors.** Follow **Handle typed responses** to see how the [server page](<./app/(examples)/response-handling/page.tsx>) calls a [user procedure](./app/api/procedure-contract/%5BuserId%5D/route.ts) and distinguishes [guarded route errors](#handle-known-errors) by status and code.

## Choose a client origin

Both clients use the generated `PathStructure`. The request destination depends on where the code runs.

- **Browser.** The walkthrough passes `process.env.NEXT_PUBLIC_RPC_BASE_PATH ?? ""` to `createRpcClient<PathStructure>()`. This sends same-origin requests and includes the [configured base path](./next.config.ts) when present.
- **Server.** The response handling page passes [`serverRpcOrigin()`](./src/lib/server-rpc-origin.ts). Set `RPC_ORIGIN` to the trusted app URL, including any base path, when it differs from `http://127.0.0.1:3000`.

## Export OpenAPI 3.1

Stop the dev server before exporting. Follow [the export and verification commands](./OPENAPI.md#run-the-fixture) to generate `.next/fixture.openapi.json` and compare it with a fresh export using `--check`. The [operation selection](./src/openapi.ts) covers `GET /api/procedure-contract/{userId}` from the response handling page and `POST /api/posts` from the walkthrough. Check `x-coverage` for excluded routes and incomplete responses.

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

The `rpc4next init` layout puts reusable procedures in the private `app/_rpc` folder. For a new typed route, import [appRouteProcedure](./app/_rpc/route-procedure.ts) and the generated `routeContract` beside the route. Start with `.forRoute(routeContract)`, declare validation, then finish with `.handle(...).get()` or `.handle(...).post()`. For a group of protected routes, define a shared preset that declares its inputs before using them.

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
