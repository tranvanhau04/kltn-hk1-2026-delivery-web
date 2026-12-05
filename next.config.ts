import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.amazonaws.com",
      },
      {
        protocol: "https",
        hostname: "**.up.railway.app",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "3001",
      },
    ],
  },
  async redirects() {
    return [
      {
        source: "/portal/cod",
        destination: "/portal/finance",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
