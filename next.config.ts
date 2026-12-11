import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Route handlers load the ffish rules WASM from node_modules at runtime;
  // make sure serverless tracing bundles it.
  outputFileTracingIncludes: {
    "/api/variants": ["./node_modules/ffish-es6/ffish.wasm"],
  },
  // The Fairy-Stockfish WASM engine is multithreaded and needs
  // SharedArrayBuffer, which requires cross-origin isolation. Keep all
  // subresources same-origin (COEP require-corp blocks cross-origin ones).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      },
    ];
  },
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
