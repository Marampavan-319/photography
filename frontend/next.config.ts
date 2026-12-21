import type { NextConfig } from "next";
import { execFileSync } from "node:child_process";

const activeBranch =
  process.env.VERCEL_GIT_COMMIT_REF ||
  process.env.GITHUB_REF_NAME ||
  process.env.NEXT_PUBLIC_DEPLOYMENT_BRANCH ||
  (() => {
    try {
      return execFileSync("git", ["branch", "--show-current"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    } catch {
      return "";
    }
  })();

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_DEPLOYMENT_BRANCH: activeBranch,
  },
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
