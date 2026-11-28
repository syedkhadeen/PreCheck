import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // deepagents / LangChain are ESM-only; they must be bundled, not externalized
  // (externalizing makes the serverless runtime require() them → "Cannot use
  // import statement outside a module"). `ws` is installed so langsmith's
  // optional import resolves during bundling.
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
