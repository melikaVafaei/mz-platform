import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@mz/ui-shared"],
  // ui-shared uses react-query; because it sits outside node_modules,
  // alias the name to this app's installed copy (same as the other apps).
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@tanstack/react-query": require.resolve("@tanstack/react-query"),
    };
    return config;
  },
  output: "standalone",
};

export default nextConfig;
