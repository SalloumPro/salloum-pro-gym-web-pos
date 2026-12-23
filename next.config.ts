import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Auth + tenant DB reads are request-scoped; keep classic dynamic rendering.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
