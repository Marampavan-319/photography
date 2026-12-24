import type { NextConfig } from "next";
import { CATALOGUE_IMAGE_SLOTS } from "./src/lib/catalogue-image-slots";
const nextConfig: NextConfig = {
  // Hide the Next.js development indicator and its route/bundler menu.
  devIndicators: false,
  images: {
    unoptimized: false,
    localPatterns: [{ pathname: "/api/catalogue-images/**" }],
    remotePatterns: [],
    formats: ["image/webp"],
    minimumCacheTTL: 300,
    maximumRedirects: 1,
  },
  // Legacy /images URLs in the catalogue, stored orders and CSS use the same resolver.
  async rewrites() {
    return {
      beforeFiles: Object.keys(CATALOGUE_IMAGE_SLOTS).map(alias => ({
        source: "/images/" + alias,
        destination: "/api/catalogue-images/" + alias,
      })),
      afterFiles: [], fallback: [],
    };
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
