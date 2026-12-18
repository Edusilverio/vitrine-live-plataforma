import "server-only";
import { consultar, tabela } from "@/lib/bq/cliente";
import type { Agregado } from "@/lib/metricas";
import type { Periodo } from "@/lib/periodo";

const MACRO = tabela("macro_lives");

/**
 * Escopo de dados: contas que a consulta pode ler (todos = sem filtro) e se valores em R$ saem do servidor.
 * Nas páginas, use escopoPagina (lib/dados/escopo.ts), que soma o cadastro do usuário ao filtro de shopping/marca.
 */
export type Escopo = { todos: boolean; creators: string[]; valores: boolean };

// Campos monetários: viram NaN ("–" na tela, e somas/divisões também dão "–") para quem não vê valores.
const MONETARIO = /^(gmv|custo_ads|ticket|gpm|aov)/;
export function ocultar<T>(linhas: T[], e: Escopo): T[] {
  if (e.valores) return linhas;
  return linhas.map((l) => {
    const o = { ...l } as Record<string, unknown>;
    for (const k of Object.keys(o)) if (MONETARIO.test(k) && typeof o[k] === "number") o[k] = NaN;
    return o as T;
  });
}

const FILTRO_ESCOPO = "(@todos OR creator_usuario IN UNNEST(@creators))";

// Somas que alimentam todas as métricas do catálogo (lib/metricas.ts).
const AGREGADO = `
  COUNT(*) AS lives,
  COUNT(DISTINCT creator_usuario) AS creators,
  COUNTIF(gmv_atribuido > 0) AS lives_com_venda,
  IFNULL(SUM(CAST(gmv_atribuido AS FLOAT64)), 0) AS gmv,
  IFNULL(SUM(CAST(gmv_direto AS FLOAT64)), 0) AS gmv_direto,
  IFNULL(SUM(itens_atribuidos), 0) AS itens,
  IFNULL(SUM(pedidos_pagos), 0) AS pedidos,
  IFNULL(SUM(clientes), 0) AS clientes,
  IFNULL(SUM(espectadores), 0) AS espectadores,
  IFNULL(SUM(visualizacoes), 0) AS visualizacoes,
  IFNULL(SUM(duracao_s), 0) / 3600 AS horas,
  IFNULL(SUM(curtidas), 0) AS curtidas,
  IFNULL(SUM(comentarios), 0) AS comentarios,
  IFNULL(SUM(compartilhamentos), 0) AS compartilhamentos,
  IFNULL(SUM(novos_seguidores), 0) AS novos_seguidores,
  IFNULL(SUM(impressoes_produto), 0) AS impressoes_produto,
  IFNULL(SUM(cliques_produto), 0) AS cliques_produto,
  IFNULL(SUM(duracao_media_s * visualizacoes), 0) AS seg_assistidos`;

export const AGREGADO_VAZIO: Agregado = {
  lives: 0, creators: 0, lives_com_venda: 0, gmv: 0, gmv_direto: 0, itens: 0, pedidos: 0, clientes: 0,
  espectadores: 0, visualizacoes: 0, horas: 0, curtidas: 0, comentarios: 0, compartilhamentos: 0,
  novos_seguidores: 0, impressoes_produto: 0, cliques_produto: 0, seg_assistidos: 0,
};

function paramsBase(p: Periodo, e: Escopo) {
  return { de: p.de, ate: p.ate, ant_de: p.anteriorDe, ant_ate: p.anteriorAte, todos: e.todos, creators: e.creators };
}

/** Agregado do período e do período anterior de mesmo tamanho. */
export async function resumo(p: Periodo, e: Escopo): Promise<{ atual: Agregado; anterior: Agregado }> {
  const linhas = await consultar<Agregado & { per: string }>(
    `SELECT IF(data >= DATE(@de), 'atual', 'anterior') AS per, ${AGREGADO}
     FROM ${MACRO}
     WHERE data BETWEEN DATE(@ant_de) AND DATE(@ate) AND ${FILTRO_ESCOPO}
     GROUP BY per`,
    paramsBase(p, e),
  );
  const pega = (k: string) => ({ ...AGREGADO_VAZIO, ...(linhas.find((l) => l.per === k) ?? {}) });
  const [atual, anterior] = ocultar([pega("atual"), pega("anterior")], e);
  return { atual, anterior };
}

export type PontoSerie = Agregado & { data: string };

/** Série por dia (até 92 dias) ou por semana (segunda-feira), sem buracos. */
export async function serie(p: Periodo, e: Escopo): Promise<{ grao: "dia" | "semana"; pontos: PontoSerie[] }> {
  const grao = p.dias > 92 ? "semana" : "dia";
  const chave = grao === "dia" ? "data" : "DATE_TRUNC(data, WEEK(MONDAY))";
  const linhas = await consultar<PontoSerie>(
    `SELECT CAST(${chave} AS STRING) AS data, ${AGREGADO}
     FROM ${MACRO}
     WHERE data BETWEEN DATE(@de) AND DATE(@ate) AND ${FILTRO_ESCOPO}
     GROUP BY 1 ORDER BY 1`,
    paramsBase(p, e),
  );
  const porData = new Map(linhas.map((l) => [l.data, l]));
  const pontos: PontoSerie[] = [];
  const d = new Date(p.de + "T12:00:00Z");
  if (grao === "semana") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const fim = new Date(p.ate + "T12:00:00Z");
  while (d <= fim) {
    const k = d.toISOString().slice(0, 10);
    pontos.push(porData.get(k) ?? { ...AGREGADO_VAZIO, data: k });
    d.setUTCDate(d.getUTCDate() + (grao === "dia" ? 1 : 7));
  }
  return { grao, pontos: ocultar(pontos, e) };
}

export type LinhaCreator = Agregado & { creator: string; nome: string; gmv_anterior: number; ultima_live: string };

/** Uma linha por creator com o agregado do período e o GMV do período anterior. */
export async function porCreator(p: Periodo, e: Escopo): Promise<LinhaCreator[]> {
  return consultar<LinhaCreator>(
    `WITH base AS (
       SELECT *, data >= DATE(@de) AS atual FROM ${MACRO}
       WHERE data BETWEEN DATE(@ant_de) AND DATE(@ate) AND ${FILTRO_ESCOPO}
     ),
     nomes AS (
       SELECT creator_usuario, ARRAY_AGG(creator_nome ORDER BY data DESC LIMIT 1)[OFFSET(0)] AS nome
       FROM base GROUP BY 1
     ),
     ant AS (
       SELECT creator_usuario, SUM(CAST(gmv_atribuido AS FLOAT64)) AS gmv_anterior
       FROM base WHERE NOT atual GROUP BY 1
     )
     SELECT b.creator_usuario AS creator, n.nome, IFNULL(a.gmv_anterior, 0) AS gmv_anterior,
            CAST(MAX(b.data) AS STRING) AS ultima_live, ${AGREGADO.replaceAll("creator_usuario", "b.creator_usuario")}
     FROM base b JOIN nomes n USING (creator_usuario) LEFT JOIN ant a USING (creator_usuario)
     WHERE b.atual
     GROUP BY b.creator_usuario, n.nome, a.gmv_anterior
     ORDER BY ${e.valores ? "gmv" : "espectadores"} DESC`,
    paramsBase(p, e),
  ).then((l) => ocultar(l, e));
}

export type CelulaHorario = { dia_semana: number; hora: number; lives: number; gmv: number; horas: number };

/** Lives por dia da semana (1 = domingo) e hora de início (São Paulo). */
export async function porHorario(p: Periodo, e: Escopo): Promise<CelulaHorario[]> {
  return consultar<CelulaHorario>(
    `SELECT EXTRACT(DAYOFWEEK FROM DATETIME(inicio_ts, 'America/Sao_Paulo')) AS dia_semana,
            EXTRACT(HOUR FROM DATETIME(inicio_ts, 'America/Sao_Paulo')) AS hora,
            COUNT(*) AS lives,
            IFNULL(SUM(CAST(gmv_atribuido AS FLOAT64)), 0) AS gmv,
            IFNULL(SUM(duracao_s), 0) / 3600 AS horas
     FROM ${MACRO}
     WHERE data BETWEEN DATE(@de) AND DATE(@ate) AND ${FILTRO_ESCOPO} AND inicio_ts IS NOT NULL
     GROUP BY 1, 2`,
    paramsBase(p, e),
  ).then((l) => ocultar(l, e));
}

export type LinhaLive = {
  room_id: string; creator: string; nome: string; titulo: string; data: string; inicio: string;
  duracao_s: number; gmv: number; gmv_direto: number; itens: number; pedidos: number; clientes: number;
  espectadores: number; visualizacoes: number; cliques_produto: number; impressoes_produto: number;
  novos_seguidores: number; comentarios: number; duracao_media_s: number; produtos: number;
};

/** Lives do período (mais recentes primeiro). */
export async function lives(p: Periodo, e: Escopo, limite = 2000): Promise<LinhaLive[]> {
  return consultar<LinhaLive>(
    `SELECT room_id, creator_usuario AS creator, creator_nome AS nome, titulo, CAST(data AS STRING) AS data,
            FORMAT_DATETIME('%H:%M', DATETIME(inicio_ts, 'America/Sao_Paulo')) AS inicio,
            IFNULL(duracao_s, 0) AS duracao_s,
            IFNULL(CAST(gmv_atribuido AS FLOAT64), 0) AS gmv, IFNULL(CAST(gmv_direto AS FLOAT64), 0) AS gmv_direto,
            IFNULL(itens_atribuidos, 0) AS itens, IFNULL(pedidos_pagos, 0) AS pedidos, IFNULL(clientes, 0) AS clientes,
            IFNULL(espectadores, 0) AS espectadores, IFNULL(visualizacoes, 0) AS visualizacoes,
            IFNULL(cliques_produto, 0) AS cliques_produto, IFNULL(impressoes_produto, 0) AS impressoes_produto,
            IFNULL(novos_seguidores, 0) AS novos_seguidores, IFNULL(comentarios, 0) AS comentarios,
            IFNULL(duracao_media_s, 0) AS duracao_media_s, IFNULL(produtos, 0) AS produtos
     FROM ${MACRO}
     WHERE data BETWEEN DATE(@de) AND DATE(@ate) AND ${FILTRO_ESCOPO}
     ORDER BY inicio_ts DESC
     LIMIT ${Math.floor(limite)}`,
    paramsBase(p, e),
  ).then((l) => ocultar(l, e));
}

/** Quando a base foi atualizada pela última vez e até que dia há lives. */
export async function atualizacao(): Promise<{ atualizado_em: string | null; ultima_data: string | null }> {
  const [l] = await consultar<{ atualizado_em: string | null; ultima_data: string | null }>(
    `SELECT CAST(MAX(atualizado_em) AS STRING) AS atualizado_em, CAST(MAX(data) AS STRING) AS ultima_data FROM ${MACRO}`,
  );
  return l ?? { atualizado_em: null, ultima_data: null };
}

export type AgregadoConta = Agregado & { creator: string; per: "atual" | "anterior" };

/** Agregado por conta, no período e no anterior: base para somar por shopping/marca (relatório por shopping). */
export async function porContaEPeriodo(p: Periodo, e: Escopo): Promise<AgregadoConta[]> {
  return consultar<AgregadoConta>(
    `SELECT creator_usuario AS creator, IF(data >= DATE(@de), 'atual', 'anterior') AS per, ${AGREGADO}
     FROM ${MACRO}
     WHERE data BETWEEN DATE(@ant_de) AND DATE(@ate) AND ${FILTRO_ESCOPO}
     GROUP BY 1, 2`,
    paramsBase(p, e),
  ).then((l) => ocultar(l, e));
}

/** Soma agregados (taxas são recalculadas depois, sempre ponderadas). */
export function somar(linhas: Agregado[]): Agregado {
  const t = { ...AGREGADO_VAZIO };
  for (const l of linhas) for (const k of Object.keys(t) as (keyof Agregado)[]) t[k] += Number(l[k]);
  return t;
}
