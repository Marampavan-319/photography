import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  // Hide the Next.js development indicator and its route/bundler menu.
  devIndicators: false,
  images: {
    unoptimized: true,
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
