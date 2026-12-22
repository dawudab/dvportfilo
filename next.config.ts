import type { NextConfig } from "next";

// Static export: every route is pre-rendered to plain HTML at build time,
// so the site can be hosted on Netlify (or any static host) with no server.
// cacheComponents / partialPrefetching are not supported with output: 'export'.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
