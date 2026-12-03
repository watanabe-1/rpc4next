import type { NextConfig } from "next";

const basePath = process.env.RPC4NEXT_BASE_PATH_FIXTURE === "1" ? "/docs" : "";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  basePath,
  env: { NEXT_PUBLIC_RPC_BASE_PATH: basePath },
  ...(basePath
    ? {
        distDir: ".next-base-path",
        async rewrites() {
          return [{ source: "/public-user/:userId", destination: "/api/users/:userId" }];
        },
      }
    : {}),
};

export default nextConfig;
