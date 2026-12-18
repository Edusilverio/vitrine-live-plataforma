import "server-only";
import { BigQuery } from "@google-cloud/bigquery";
import { DEMO } from "@/lib/demo/modo";
import { consultarDemo } from "@/lib/demo/duck";

// Somente leitura. Nunca escrever no dataset da extração (tiktok_lives).
export const BQ = {
  projeto: process.env.BQ_PROJETO || "seu-projeto",
  local: process.env.BQ_LOCAL || "southamerica-east1",
  extracao: process.env.BQ_DATASET_EXTRACAO || "tiktok_lives",
};

/** Nome totalmente qualificado de uma tabela/view do dataset da extração. */
export const tabela = (nome: string) => (DEMO ? nome : `\`${BQ.projeto}.${BQ.extracao}.${nome}\``);

let cliente: BigQuery | null = null;
export function bq(): BigQuery {
  // GOOGLE_APPLICATION_CREDENTIALS (conta de serviço) quando definido; senão, ADC do gcloud.
  cliente ??= new BigQuery({ projectId: BQ.projeto, location: BQ.local });
  return cliente;
}

const cache = new Map<string, { expira: number; valor: Promise<unknown[]> }>();
const ttlMs = () => Number(process.env.BQ_CACHE_MIN || 30) * 60_000;

type Parametros = Record<string, string | number | boolean | null | string[]>;

/**
 * Consulta parametrizada com cache em memória (os dados mudam uma vez por dia).
 * NUMERIC deve vir com CAST(... AS FLOAT64) na própria consulta.
 */
export async function consultar<T>(sql: string, params: Parametros = {}): Promise<T[]> {
  const chave = sql + "\u0000" + JSON.stringify(params);
  const agora = Date.now();
  const hit = cache.get(chave);
  if (hit && hit.expira > agora) return hit.valor as Promise<T[]>;

  const types: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(params)) if (Array.isArray(v)) types[k] = ["STRING"];

  const valor = DEMO ? consultarDemo<T>(sql, params) : bq()
    .query({ query: sql, params, types, location: BQ.local, useQueryCache: true })
    .then(([linhas]) => linhas.map(normalizar) as T[]);
  cache.set(chave, { expira: agora + ttlMs(), valor });
  valor.catch(() => cache.delete(chave)); // erro não fica em cache
  return valor;
}

// DATE/TIMESTAMP chegam como objetos { value }; viram texto.
export function normalizar(linha: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(linha)) {
    out[k] = v && typeof v === "object" && "value" in (v as object) ? (v as { value: unknown }).value : v;
  }
  return out;
}

export function limparCache() {
  cache.clear();
}
