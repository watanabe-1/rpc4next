# OpenAPI 3.1 experiment

This fixture explores [#782](https://github.com/watanabe-1/rpc4next/issues/782). It adds no public API, CLI flags, production dependency or documentation endpoint.

## Generate and inspect

From the repository root in PowerShell, run

```powershell
bun run integration:next-app:generate
$env:RPC4NEXT_OPENAPI = "1"
bun run --cwd integration/next-app dev
```

After successful startup, read `integration/next-app/.next/openapi.json`. Stop the server and clear the variable with `Remove-Item Env:RPC4NEXT_OPENAPI`. Restart after contract changes. A failed startup can leave a previous file on disk. Only compare successful runs. Fixed selection order, sorted exclusions and no clock or request data allow a byte comparison against a saved copy.

The normal Playwright project enables generation on its own server. Stop existing servers on port 3100 before running `bun run integration:next-app:e2e`. The basePath project runs separately and the document assumes a root deployment.

## What the prototype reads

1. The CLI already emits route table paths, methods and lazy imports in `src/generated/rpc-test-manifest.ts`. The fixture selects two operations by path and method before loading modules. Pages and unselected handlers are never invoked.
2. Node.js [Next instrumentation](https://nextjs.org/docs/app/guides/instrumentation) runs the loader at server startup. The real dev server resolved TypeScript, the `@/` alias, generated sibling contracts, `rpc4next/server` and its `server-only` marker. No standalone loader or handler calls are needed. Selected imports run top-level code and must be trusted, startup-safe and have their environment available. Bundling can still require resolving other manifest imports. Edge, production builds and arbitrary projects remain unverified.
3. `src/openapi.ts` uses the internal procedure reader to verify the route binding and method. It projects only summary, tags and deprecated from metadata. The fixture can depend on repository internals during investigation. A packaged implementation needs a supported reader and a route-only manifest.
4. Conversion requests draft 2020-12 from Standard JSON Schema input or output. Validation alone cannot supply this. The pure assembler combines operations, exclusions and incomplete coverage into one 3.1.0 document.

| HTTP observation                                                                       | Contract in the document                                                          |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| GET `/api/procedure-contract/a%20b` decoded the ID to `a b`                            | Required simple string path parameter `{userId}`                                  |
| Omitted `includePosts` gave false, literal `true` and `false` worked, `1` returned 400 | Optional form query string with two enum values                                   |
| POST `/api/posts` accepted a nonempty title and rejected missing or empty titles       | Required JSON body, required title with minimum length 1                          |
| GET returned 200 and POST returned 201                                                 | Explicit per-operation success status and description, JSON body from `.output()` |

The Playwright test parses actual success bodies using the emitted schemas. Only single string values are supported for parameters. Repeated keys, arrays and nested objects need separate serialization tests. The two response schemas are declared once in the routes. The selection supplies descriptions and statuses, with JSON fixed by scope. Each operation explicitly documents a 400 from the validation handler. An empty Media Type Object indicates that the error body schema is unknown. No catalog expansion or runtime policy follows from the selection.

## Failure and coverage rules

- A selected missing export, plain handler, mismatched binding, missing output, unsupported input, import failure or conversion error aborts generation with the method, path and cause. Catch-all paths, headers, cookies, multipart, files, streams and methods beyond GET and POST are outside this prototype. Select only audited JSON handlers. A schema cannot prove the transport or enumerate response branches.
- `x-coverage.excluded` lists manifest operations outside the selection. `x-coverage.incomplete` flags each selected operation because middleware, validation overrides and exception handlers can exit independently. The shared 500 handler and error details are intentionally undocumented.
- The converter accepts only flat objects with a small string/boolean keyword subset. It rejects unconstrained properties and incompatible conversions. Defaults can make input optional and output required. A string transform can describe input while throwing on output. Zod coercion can report a number despite receiving text. A fixture-specific guard rejects detected coercion including boolean coercion. Converter output alone cannot expose arbitrary refinements or hidden transforms. Dates, bigint, undefined and custom JSON serialization need explicit wire representations before widening support.

## Swagger UI evaluation

With [Swagger UI dist](https://swagger.io/docs/open-source-tools/swagger-ui/usage/installation/) 5.29.0 assets served locally alongside a copy of the document, use this HTML on a local HTTP origin.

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

## Next decisions

1. Keep the fixture experiment opt-in. Compare a Next-hosted export step with a standalone loader on projects with environment checks, aliases and server-only imports. Verify production builds, stale output handling and base paths before choosing a CLI or configuration shape.
2. Evaluate reusable status and error annotations plus adapters for converters that lose wire information. Prefer Standard JSON Schema to avoid a dependency per validator. Vendor adapters add version maintenance and should be optional. Test additional transports, methods and path patterns incrementally.
3. Decide packaging after checking independent OpenAPI validators and clients. Hand-maintained OpenAPI works for plain handlers but duplicates schemas and can drift. A custom documentation site could expose procedure-specific gaps directly but adds UI maintenance and lacks the cross-language tooling available with OpenAPI. Keep the renderer separate.
