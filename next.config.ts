import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite ships WASM + data files that must be loaded from node_modules at
  // runtime rather than bundled. mammoth/sanitize-html are Node-only parsers.
  serverExternalPackages: ["@electric-sql/pglite", "mammoth", "sanitize-html"],
  poweredByHeader: false,
};

export default nextConfig;
