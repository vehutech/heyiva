import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (tests and DATABASE_URL=pglite) loads its own WebAssembly: keep it out of the bundle.
  serverExternalPackages: ["@electric-sql/pglite"],
  // db/schema.sql is read at runtime by the pglite path; include it in the server output.
  outputFileTracingIncludes: { "/**": ["./db/schema.sql"] },
};

export default nextConfig;
