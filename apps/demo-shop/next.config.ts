import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@seatly/venue-core", "@seatly/seat-picker"],
  // Stop Next.js from writing an AGENTS.md (agent rules) into the repo.
  agentRules: false,
  // Same reason: skip the agent upgrade prompt/files.
  experimental: { agentUpgrade: false },
};

export default nextConfig;
