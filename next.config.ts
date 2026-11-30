import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Deploy: Vercel (build nativo), Docker/node (`next start`).
  // O `output: "standalone"` do sandbox foi removido — ver docs/DEPLOY.md.
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
