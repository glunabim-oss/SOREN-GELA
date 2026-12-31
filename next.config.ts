import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  experimental: { proxyClientMaxBodySize: `${Number(process.env.SUBIDA_MAXIMA_MB ?? 50) + 2}mb` },
};
export default config;
