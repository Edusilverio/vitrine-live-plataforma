import "server-only";
// BigQuery da demo: as mesmas consultas, traduzidas para o DuckDB e rodadas em .demo/dados.duckdb
// (tabelas fictícias geradas por scripts/gerar-demo.mjs, com as mesmas colunas das tabelas do BigQuery).
import path from "node:path";
import { DuckDBInstance, type DuckDBConnection } from "@duckdb/node-api";
import { PASTA_DEMO } from "./modo";
import { traduzir, type Parametros } from "./tradutor";

const g = globalThis as typeof globalThis & { __demoDuck?: Promise<DuckDBConnection> };

function conexao() {
  g.__demoDuck ??= DuckDBInstance.create(path.join(PASTA_DEMO, "dados.duckdb"), { access_mode: "READ_ONLY" }).then((i) => i.connect());
  g.__demoDuck.catch(() => { g.__demoDuck = undefined; });
  return g.__demoDuck;
}

// Tipos numéricos voltam como texto no JSON do DuckDB (BIGINT, DECIMAL...): viram number, como no cliente do BigQuery.
const NUMERICO = /^(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT|UTINYINT|USMALLINT|UINTEGER|UBIGINT|UHUGEINT|FLOAT|DOUBLE|DECIMAL)/;

export async function consultarDemo<T>(sql: string, params: Parametros = {}): Promise<T[]> {
  const c = await conexao();
  const leitor = await c.runAndReadAll(traduzir(sql, params));
  const tipos = leitor.columnTypes().map((t) => NUMERICO.test(t.toString()));
  const nomes = leitor.columnNames();
  return leitor.getRowObjectsJson().map((linha) => {
    const out: Record<string, unknown> = {};
    nomes.forEach((n, i) => {
      const v = linha[n];
      out[n] = tipos[i] && v !== null && v !== undefined ? Number(v) : v;
    });
    return out as T;
  });
}
