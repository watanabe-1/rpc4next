# Export OpenAPI 3.1

The fixture uses the public [server helper](./src/openapi.ts) and [Next.js instrumentation](./instrumentation.ts) to export two procedures. The [project README](../../README.md#export-openapi-31) includes a minimal application setup.

## Run the fixture

Stop any Next.js server using this app's build directory. Run from the repository root.

```sh
bun run build
bun run integration:next-app:generate
bun run --cwd integration/next-app generate:openapi
bun run --cwd integration/next-app generate:openapi --check
```

Inspect `integration/next-app/.next/fixture.openapi.json`. The regular Playwright suite runs the export before starting its HTTP server. Run `bun run integration:next-app:e2e` for the HTTP and basePath checks. The document uses root-relative paths. Set the server URL in your documentation tooling for deployments under a base path.

## How the export works

1. Run `next typegen` and `rpc4next` first. In CI with committed generated files, use `rpc4next --check` after typegen to detect a stale manifest before exporting.
2. Run `rpc4next openapi` from the application root. The CLI resolves the application's Next.js installation and prepares a development server without listening on an HTTP port. Next.js loads TypeScript, aliases and server-only modules. Startup hooks and module initializers run with the application's environment. Only use trusted code. Next.js can update its own caches and configuration files.
3. The CLI sets `RPC4NEXT_OPENAPI_OUTPUT` to a fresh temporary filename. Leave this variable unset outside the command. In the Node.js branch of `register()`, dynamically import the generated manifest and use `createOpenApiDocument(testRoutes, options)` from `rpc4next/server`. Await writing its JSON to that filename. The CLI closes the app and checks the returned document before publishing it. An absent hook, failed import or conversion cannot silently reuse a previous export.
4. The `OpenApiOptions` object supplies title, version and selected operations. Each `OpenApiOperation` names a manifest pathname and method, a JSON success status and description, and optional 4xx/5xx descriptions. The helper checks the route binding and reads schemas and descriptive metadata from the procedure without calling its handler. Next may still need to resolve all manifest imports.
5. The command writes formatted JSON with LF line endings. Use `--output` with an existing project directory and a filename such as `docs/openapi.json` or `docs/service.openapi.json`. It rejects symlinks, hard-linked files and existing files without the expected document and coverage structure. Use `--check` with the same path to compare bytes without changing the destination. Missing or stale output returns a nonzero exit code.

## HTTP comparison

| HTTP observation                                                                       | Contract in the document                                                          |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| GET `/api/procedure-contract/a%20b` decoded the ID to `a b`                            | Required simple string path parameter `{userId}`                                  |
| Omitted `includePosts` gave false, literal `true` and `false` worked, `1` returned 400 | Optional form query string with two enum values                                   |
| POST `/api/posts` accepted a nonempty title and rejected missing or empty titles       | Required JSON body, required title with minimum length 1                          |
| GET returned 200 and POST returned 201                                                 | Explicit per-operation success status and description, JSON body from `.output()` |

The Playwright test parses actual success bodies using the emitted schemas. Only single string values are supported for parameters. Repeated keys, arrays and nested objects need separate serialization tests. The two response schemas are declared once in the routes. The selection supplies descriptions and statuses, with JSON fixed by scope. Each operation explicitly documents a 400 from the validation handler. An empty Media Type Object indicates that the error body schema is unknown. No catalog expansion or runtime policy follows from the selection.

## Failure and coverage rules

- A selected missing export, plain handler, mismatched binding, missing output, unsupported input, import failure or conversion error aborts generation with the method, path and cause. Catch-all paths, headers, cookies, multipart, files, streams and methods beyond GET and POST are outside the supported subset. Select only audited JSON handlers. A schema cannot prove the transport or enumerate response branches.
- `x-coverage.excluded` lists manifest operations outside the selection. `x-coverage.incomplete` flags each selected operation because middleware, validation overrides and exception handlers can exit independently. The shared 500 handler and error details are intentionally undocumented.
- The converter accepts only flat objects with a small string/boolean keyword subset. It rejects unconstrained properties and incompatible conversions. Defaults can make input optional and output required. A string transform can describe input while throwing on output. Zod coercion can report a number despite receiving text. A Zod 4 guard rejects detected coercion including boolean coercion. Converter output alone cannot expose arbitrary refinements or hidden transforms. Dates, bigint, undefined and custom JSON serialization need explicit wire representations before widening support.

Conversion requests draft 2020-12 through Standard JSON Schema v1. The tests cover Zod 4 and ArkType 3, including callable schemas. The tested Valibot schemas provide validation only and fail with a missing converter diagnostic. Supported field constraints are string minimum length, string enums, constant values and defaults. The converter rejects other keywords to avoid silently weakening a contract.

Before publishing, review the document for private metadata and paths, including those listed in `x-coverage.excluded`. For a public copy, remove that extension if necessary and retain the full artifact for local checks.

## Swagger UI

With [Swagger UI dist](https://swagger.io/docs/open-source-tools/swagger-ui/usage/installation/) 5.29.0 assets served locally alongside a copy named `openapi.json`, use this HTML on a local HTTP origin.

```html
<link rel="stylesheet" href="./swagger-ui.css" />
<div id="docs"></div>
<script src="./swagger-ui-bundle.js"></script>
<script>
  SwaggerUIBundle({
    url: "./openapi.json",
    dom_id: "#docs",
    validatorUrl: null,
    supportedSubmitMethods: [],
    docExpansion: "full",
  });
</script>
```

Offline Chromium with the generated object passed as `spec` showed both operations, required path marker, optional query choices, JSON examples and the 200, 201 and 400 descriptions. It showed no error payload example or coverage warnings. Inspect the extension separately. Rendering does not validate runtime behavior.

## Scalar

For [Scalar's HTML integration](https://scalar.com/products/api-references/integrations/html-js), serve the browser ESM distribution of `@scalar/api-reference` locally under `./scalar/` along with its assets and the same `openapi.json`. Use an HTTP origin so the browser can fetch both files.

```html
<div id="docs"></div>
<script type="module">
  import { createApiReference } from "./scalar/esm.js";
  createApiReference("#docs", { url: "./openapi.json", hideTestRequestButton: true });
</script>
```

Both renderers are optional. The CLI installs no UI and registers no documentation endpoint.
