import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@seatly/venue-core", "@seatly/seat-picker"],
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
