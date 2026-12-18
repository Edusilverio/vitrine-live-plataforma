// Modo de dados. "demo" (padrão): tudo roda no computador, com dados fictícios gerados por scripts/gerar-demo.mjs
// (BigQuery → DuckDB em .demo/dados.duckdb; Firestore → .demo/firestore.json). "gcp": BigQuery e Firestore de verdade.
import path from "node:path";

export const DEMO = (process.env.FONTE_DADOS || "demo") !== "gcp";
export const PASTA_DEMO = path.join(process.cwd(), ".demo");
