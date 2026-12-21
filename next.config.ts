import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Use worker threads directly because childProcesses loopback TCP sockets fail with EACCES on Windows
  // and 'workerThreads' falls back to 'childProcesses' on Node >= 24.13.1.
  images: {
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    ...(process.platform === "win32"
      ? { turbopackPluginRuntimeStrategy: "forceWorkerThreads" as const }
      : {}),
    optimizePackageImports: ["lucide-react"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
