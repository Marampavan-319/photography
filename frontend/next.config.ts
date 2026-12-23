import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  // Hide the Next.js development indicator and its route/bundler menu.
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  // Legacy /images URLs in the catalogue, stored orders and CSS use the same resolver.
  async rewrites() {
    return { beforeFiles: [{ source: "/images/:path*", destination: "/api/catalogue-images/:path*" }], afterFiles: [], fallback: [] };
  },
  // Keep the local image fallback available for standalone/server deployments.
  outputFileTracingIncludes: { "/api/catalogue-images/\\[\\.\\.\\.path\\]": ["./public/images/**/*"] },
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
