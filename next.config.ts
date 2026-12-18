import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Imagem enxuta para Cloud Run: o Dockerfile define NEXT_STANDALONE=1 e copia .next/standalone.
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  // Os clientes do BigQuery e do DuckDB são só do servidor; não deve ir para o bundle.
  serverExternalPackages: ["@google-cloud/bigquery", "@duckdb/node-api"],
  poweredByHeader: false,
  // Visível também no navegador: esconde o que depende do Google (Sheets) na demonstração.
  env: { DEMO: (process.env.FONTE_DADOS || "demo") !== "gcp" ? "1" : "" },
};

export default nextConfig;
