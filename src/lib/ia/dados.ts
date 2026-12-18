import "server-only";
import { BigQuery } from "@google-cloud/bigquery";
import { GoogleAuth, Impersonated } from "google-auth-library";
import { BQ, bq } from "@/lib/bq/cliente";
import { conferirSql, ErroConsulta, objetoPermitido } from "./sql";

// O que a IA pode ler: SÓ o dataset da extração do TikTok (tiktok_lives), só SELECT, só as views tratadas
// (vw_*, uma linha por coisa, sem duplicatas de export) e a base de lives macro_lives.
// Proteções, nesta ordem: texto (um comando só, SELECT/WITH, só objetos permitidos), dry run do BigQuery
// (tipo do comando e tabelas que ele realmente lê) e teto de bytes por consulta.
// Datasets de outras plataformas entram depois: é só acrescentar em FONTES.

export const FONTES = [{ dataset: BQ.extracao, plataforma: "TikTok Shop" }];
const OCULTAS = new Set(["bruto", "extras", "arquivo"]);
export const LINHAS_MAX = 300;

const permitido = objetoPermitido;

// Consultas da IA rodam com uma conta de serviço PRÓPRIA (IA_CONTA), que só tem leitura no BigQuery e nada no
// Firestore: mesmo que uma barreira falhe, o BigQuery recusa qualquer escrita. A plataforma pega um token dela
// (Token Creator). Sem IA_CONTA, usa a conta da plataforma (também só leitura no tiktok_lives).
let bqIA: Promise<BigQuery> | null = null;
function clienteIA(): Promise<BigQuery> {
  const conta = process.env.IA_CONTA?.trim();
  if (!conta) return Promise.resolve(bq());
  bqIA ??= (async () => {
    const sourceClient = await new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] }).getClient();
    const authClient = new Impersonated({ sourceClient, targetPrincipal: conta, lifetime: 3600, delegates: [], targetScopes: ["https://www.googleapis.com/auth/bigquery"] });
    return new BigQuery({ projectId: BQ.projeto, location: BQ.local, authClient });
  })();
  bqIA.catch(() => (bqIA = null));
  return bqIA;
}

type Coluna = { tabela: string; coluna: string; tipo: string };
let esquema: { expira: number; valor: Promise<string> } | null = null;

/** Colunas de cada view permitida, em texto compacto para o modelo (cache de 1 h). */
export function esquemaTexto(): Promise<string> {
  const agora = Date.now();
  if (esquema && esquema.expira > agora) return esquema.valor;
  const valor = (async () => {
    const [linhas] = await bq().query({
      query: `SELECT table_name AS tabela, column_name AS coluna, data_type AS tipo
              FROM \`${BQ.projeto}.${BQ.extracao}.INFORMATION_SCHEMA.COLUMNS\` ORDER BY table_name, ordinal_position`,
      location: BQ.local,
    });
    const por = new Map<string, string[]>();
    for (const c of linhas as Coluna[]) {
      if (!permitido(c.tabela) || OCULTAS.has(c.coluna)) continue;
      const l = por.get(c.tabela) ?? [];
      l.push(`${c.coluna} ${c.tipo.replace("TIMESTAMP", "TS")}`);
      por.set(c.tabela, l);
    }
    return [...por].map(([t, cs]) => `\`${BQ.projeto}.${BQ.extracao}.${t}\`: ${cs.join(", ")}`).join("\n");
  })();
  esquema = { expira: agora + 3_600_000, valor };
  valor.catch(() => (esquema = null));
  return valor;
}

export { ErroConsulta };

export type Resultado = { colunas: string[]; linhas: Record<string, unknown>[]; total: number; bytes: number; cortado: boolean };

/** Roda uma consulta da IA com as proteções. `limiteBytes` = teto por consulta (o BigQuery recusa acima disso). */
export async function consultaIA(sql: string, limiteBytes: number): Promise<Resultado> {
  const s = conferirSql(sql, BQ.projeto, FONTES.map((f) => f.dataset));
  const datasets = FONTES.map((f) => f.dataset);
  const [seco] = await (await clienteIA()).createQueryJob({ query: s, location: BQ.local, dryRun: true, useLegacySql: false })
    .catch((e: Error) => { throw new ErroConsulta(`Erro no SQL: ${e.message}`); });
  const est = seco.metadata?.statistics?.query ?? {};
  if (est.statementType !== "SELECT") throw new ErroConsulta("Só é permitido SELECT.");
  for (const t of est.referencedTables ?? []) {
    if (t.projectId !== BQ.projeto || !datasets.includes(String(t.datasetId)) || String(t.tableId).includes("INFORMATION_SCHEMA"))
      throw new ErroConsulta(`A consulta lê ${t.projectId}.${t.datasetId}.${t.tableId}, fora do liberado.`);
  }
  const previsto = Number(seco.metadata?.statistics?.totalBytesProcessed ?? 0);
  if (previsto > limiteBytes) throw new ErroConsulta(`A consulta leria ${(previsto / 1e6).toFixed(0)} MB; o teto é ${(limiteBytes / 1e6).toFixed(0)} MB. Filtre por data ou escolha menos colunas.`);

  const [job] = await (await clienteIA()).createQueryJob({ query: s, location: BQ.local, useLegacySql: false, maximumBytesBilled: String(limiteBytes), jobTimeoutMs: 60_000 });
  const [linhas] = await job.getQueryResults({ maxResults: LINHAS_MAX + 1 })
    .catch((e: Error) => { throw new ErroConsulta(`Erro ao rodar: ${e.message}`); });
  const [meta] = await job.getMetadata();
  const total = Number(meta?.statistics?.query?.totalRows ?? linhas.length) || linhas.length;
  const lim = (linhas as Record<string, unknown>[]).slice(0, LINHAS_MAX).map(simples);
  return {
    colunas: lim[0] ? Object.keys(lim[0]) : [],
    linhas: lim,
    total: Math.max(total, lim.length),
    bytes: Number(meta?.statistics?.query?.totalBytesBilled ?? meta?.statistics?.totalBytesProcessed ?? previsto),
    cortado: linhas.length > LINHAS_MAX,
  };
}

// DATE/TIMESTAMP ({ value }) viram texto, NUMERIC (Big) vira número, JSON e listas ficam como estão.
function simples(l: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(l)) {
    if (v && typeof v === "object" && "value" in v) out[k] = (v as { value: unknown }).value;
    else if (v && typeof v === "object" && v.constructor?.name === "Big") out[k] = Number(String(v));
    else if (typeof v === "string" && v.length > 400) out[k] = v.slice(0, 400) + "…";
    else out[k] = v;
  }
  return out;
}
