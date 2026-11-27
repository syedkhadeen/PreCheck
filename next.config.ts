import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep Node server packages out of the bundle; they rely on Node built-ins
  // and optional deps (e.g. langsmith's optional `ws`) that must not be bundled.
  serverExternalPackages: [
    "deepagents",
    "@langchain/langgraph",
    "@langchain/core",
    "@langchain/openai",
    "langsmith",
  ],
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
