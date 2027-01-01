# Testing the Next.js integration

For an introduction to writing routes and consuming responses, start with the [examples](./README.md). This guide covers changes to the fixture, scanner and runtime.

## Choose a test

| What changed                                        | Where to look                                                                                                                                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Quick start route, page or init templates           | [Compile the README examples in a fresh project](./src/tests/generator/quick-start.test.ts)                                                                                                                        |
| Generated client inputs, responses and error unions | [Type tests](./src/type-tests/) including `ErrorResponsePayload` and `ErrorResponseCode`                                                                                                                           |
| Route handlers, middleware or validation            | [Direct handler tests](./src/tests/server/) and [HTTP requests](./e2e/routes.spec.ts)                                                                                                                              |
| Client requests and response handling               | [Runtime tests](./src/tests/client/) and [browser interactions](./e2e/client.spec.ts)                                                                                                                              |
| Route discovery or generation                       | [First generation](./src/tests/generator/metadata-first-generation.test.ts), [generator output](./src/tests/generator/generator-output.test.ts) and [folder patterns](./src/tests/routing/folder-patterns.test.ts) |
| Navigation and page rendering                       | [Example screens](./e2e/app.spec.ts), [page behavior](./e2e/pages.spec.ts) and [URL resolution](./e2e/routing.spec.ts)                                                                                             |
| URL prefixes or rewrites                            | [Base path tests](./e2e-base-path/base-path.spec.ts)                                                                                                                                                               |

For OpenAPI, the [manifest tests](./src/openapi.test.ts) check document generation. The [HTTP comparison](./e2e/openapi.spec.ts) checks live requests and responses against the exported document. The [export check](./OPENAPI.md#run-the-fixture) compares file contents without sending requests to the handlers.

Run `bun run typecheck` to check the [invalid inputs](./src/type-tests/invalid-inputs.ts). TypeScript verifies the expected errors without executing those requests. Vitest runs the files named `*.test.ts`.

The [walkthrough tests](./e2e/walkthrough.spec.ts) exercise the home page against live routes and simulate a failed request to check recovery.

The [diagnostic page](<./app/(fixtures)/procedure-examples/page.tsx>) shows the same arguments passed to the [six RPC methods](<./app/(fixtures)/procedure-examples/examples.ts>). TypeScript checks the status keys against each generated response union. Broad responses display `HttpStatusCode`. The [type assertions](./src/type-tests/procedure-examples.ts) check payloads, while [Playwright](./e2e/app.spec.ts) checks the live result inside each example. Review explanatory text when changing an endpoint.

## Validate a change

On a fresh checkout, run `bun install` and `bun run build` at the repository root. The [TypeScript configuration](./tsconfig.json) resolves `rpc4next` to source, but the fixture also needs built artifacts such as `rpc4next-shared`. The root install supplies the React types needed by Next.js.

Run these checks from the repository root after changing code. Regenerate before testing changes to routes, scanning, paths or contracts.

```bash
bun run integration:next-app:generate
bun run test
bun run lint
bun run typecheck
```

- For a focused run inside `integration/next-app`, `bun run test` regenerates files, typechecks and runs the fixture's Vitest suites. Use `bun run typecheck` for generation and type checking alone.
- For a Next.js production build, run `bun run build` inside `integration/next-app`. To check that server route source stays out of browser bundles, run the opt-in `bun run test:client-bundle` from the repository root.
- When changing integration behavior, run the browser suites as well. CI exercises the Next.js version in the root [package.json](../../package.json) and the minimum supported version, 16.3.0.

### Run Playwright

Install Chromium once from `integration/next-app` with `bunx playwright install chromium`. Stop any dev server using the fixture build directory. Then run both suites from the repository root.

```bash
bun run integration:next-app:e2e
```

The `e2e` script regenerates RPC types and exports OpenAPI before launching Playwright. If you invoke Playwright directly, [generate both artifacts first](./OPENAPI.md#run-the-fixture).

The [standard suite](./playwright.config.ts) starts the app on port 3100 and the [base path suite](./playwright.base-path.config.ts) uses port 3101 under `/docs`. Each sets `RPC_ORIGIN` for server-side requests. Check that both ports are free. The standard suite can reuse an existing server outside CI, including one from a different checkout.

To run just one suite from `integration/next-app`, use `bun run e2e` or `bun run e2e:base-path`. For a visible browser, run `bun run e2e -- --headed`.

## Review generated files

The [generator configuration](./rpc4next.config.json) selects the app directory, output path, contract filename and page sources for ambiguous URLs. Review changes to the following tracked files in Git. Regenerate them from their inputs instead of editing them by hand.

- `src/generated/rpc.ts` defines the public `PathStructure`.
- `src/generated/rpc-test-manifest.ts` maps test entries to fixture modules.
- `app/**/route-contract.ts` supplies the contract beside each generated entry.

Standalone generation runs `next typegen` before the CLI. For watch mode, start `bun run integration:next-app:dev` at the root and run `bun run integration:next-app:watch` in another terminal. The watcher reads metadata from the active development server.

Inside `integration/next-app`, `bun run generate:rpc` and `bun run generate:rpc:watch` use the CLI source. To test the packaged entry point, rebuild from the root and use `bun run generate:rpc:dist` or `bun run generate:rpc:dist:watch` inside the fixture.

## Preserve the cases behind the folder names

The `(examples)` group collects application examples and `(fixtures)` collects diagnostics and regression cases. Route groups leave the public URL unchanged. For example, [the browser test page](<./app/(fixtures)/e2e-client/page.tsx>) still opens at `/e2e-client`.

- `app/(fixtures)/param-names`, `app/(fixtures)/reserved-routes` and `app/(fixtures)/static-encoding` exercise parameter collisions, reserved client keys and URL encoding.
- The pattern fixtures cover dynamic, catch-all and optional catch-all segments, route groups, private folders, escaped underscores (`%5F`) and promised `searchParams`.
- Parallel slot names disappear from `PathStructure`. Their child pages still have public URLs such as `/patterns/parallel/views` and `/patterns/parallel/members`. Intercepted UI branches stay out of the generated public paths.
- [Invalid output](./app/api/procedure-invalid-output/route.ts) and [default errors](./app/api/procedure-defaults-error/route.ts) deliberately exercise failure paths.

See the Next.js guides on [dynamic routes](https://nextjs.org/docs/app/building-your-application/routing/dynamic-routes), [route groups](https://nextjs.org/docs/app/building-your-application/routing/route-groups), [parallel routes](https://nextjs.org/docs/app/building-your-application/routing/parallel-routes), [intercepting routes](https://nextjs.org/docs/app/building-your-application/routing/intercepting-routes), [colocation](https://nextjs.org/docs/app/building-your-application/routing/colocation) and [page props](https://nextjs.org/docs/app/api-reference/file-conventions/page).
