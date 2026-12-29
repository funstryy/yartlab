import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Use standalone output for Docker/Node self-hosting, and standard Next.js output on Netlify
  output: process.env.NETLIFY ? undefined : "standalone",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
