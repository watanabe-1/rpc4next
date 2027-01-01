import { createOpenApiDocument, type OpenApiOptions } from "rpc4next/server";
import { z } from "zod";

import { testRoutes } from "./generated/rpc-test-manifest";

const validationError = z.object({
  error: z.object({
    code: z.literal("BAD_REQUEST"),
    message: z.string(),
    details: z.object({
      target: z.string(),
      issues: z.array(z.object({ message: z.string(), path: z.array(z.string()) })),
    }),
  }),
});

export const options = {
  info: { title: "rpc4next fixture", version: "0.1.0" },
  operations: [
    {
      pathname: "/api/posts",
      method: "POST",
      status: 201,
      description: "Post created",
      errors: { 400: { description: "Invalid JSON or title", schema: validationError } },
    },
    {
      pathname: "/api/procedure-contract/[userId]",
      method: "GET",
      status: 200,
      description: "User details",
      errors: { 400: "Invalid route parameters or query" },
    },
    ...(["PUT", "PATCH", "DELETE"] as const).map((method) => ({
      pathname: "/api/openapi-items/[[...parts]]",
      method,
      status: 200,
      description: "Item operation completed",
      errors: { 400: { description: "Invalid input", schema: validationError } },
    })),
  ],
} satisfies OpenApiOptions;

export const generateDocument = () => createOpenApiDocument(testRoutes, options);
