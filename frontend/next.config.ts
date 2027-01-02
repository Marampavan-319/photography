import type { NextConfig } from "next";
import { CATALOGUE_IMAGE_SLOTS } from "./src/lib/catalogue-image-slots";
const nextConfig: NextConfig = {
  // Allow both localhost and 127.0.0.1 during local Next.js 16 Turbopack development
  // so HMR WebSockets succeed without stalling client hydration.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // Hide the Next.js development indicator and its route/bundler menu.
  devIndicators: false,
  images: {
    unoptimized: true,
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
