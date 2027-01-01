import { createOpenApiDocument, type OpenApiOptions } from "rpc4next/server";

import { testRoutes } from "./generated/rpc-test-manifest";

export const options = {
  info: { title: "rpc4next fixture", version: "0.1.0" },
  operations: [
    {
      pathname: "/api/posts",
      method: "POST",
      status: 201,
      description: "Post created",
      errors: { 400: "Invalid JSON or title" },
    },
    {
      pathname: "/api/procedure-contract/[userId]",
      method: "GET",
      status: 200,
      description: "User details",
      errors: { 400: "Invalid route parameters or query" },
    },
  ],
} satisfies OpenApiOptions;

export const generateDocument = () => createOpenApiDocument(testRoutes, options);
