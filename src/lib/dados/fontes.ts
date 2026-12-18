import "server-only";
import { consultar, tabela } from "@/lib/bq/cliente";
import type { Periodo } from "@/lib/periodo";
import { ocultar, type Escopo } from "./macro";

/**
 * Fontes de GMV além das lives (Análise de produto, de vídeo e da loja, no Partner Center).
 *
 * GMV consolidado = Análise de produto (vw_produto_diario): GMV atribuído às contas da agência, já separado por origem
 * (LIVE + vídeo + vitrine/cartão = total). É a única fonte que soma tudo sem contar a mesma venda duas vezes.
 * O GMV da loja (vw_shop_diario) NÃO entra na soma: inclui vendas que não passaram pela agência e já contém lives e vídeos.
 * Produto e vídeo são por data da venda (métricas do dia); a macro de lives é por data da live.
 */

const FILTRO_ESCOPO = "(@todos OR creator_usuario IN UNNEST(@creators))";
const params = (p: Periodo, e: Escopo) => ({ de: p.de, ate: p.ate, ant_de: p.anteriorDe, ant_ate: p.anteriorAte, todos: e.todos, creators: e.creators });
const PER = "IF(data >= DATE(@de), 'atual', 'anterior')";
const NOS_DOIS = "data BETWEEN DATE(@ant_de) AND DATE(@ate)";

export type GmvFontes = {
  gmv: number;
  gmv_live: number;
  gmv_video: number;
  gmv_cartao: number;
  gmv_direto: number;
  pedidos: number;
  itens: number;
  contas: number;
  /** GMV de live de contas que não aparecem no export da Análise de LIVE (sem número de lives, horas etc.). */
  gmv_live_fora_base: number;
};
const GMV_VAZIO: GmvFontes = { gmv: 0, gmv_live: 0, gmv_video: 0, gmv_cartao: 0, gmv_direto: 0, pedidos: 0, itens: 0, contas: 0, gmv_live_fora_base: 0 };

export type DadosGmv = {
  atual: GmvFontes;
  anterior: GmvFontes;
  /** Contas com GMV de live no período e fora do export de lives (nome e valor), da maior para a menor. */
  foraBase: { conta: string; nome: string; gmv_live: number }[];
  /** Último dia com dados de produto (a carga é de D-1). */
  ate: string | null;
};

export async function gmvPorFonte(p: Periodo, e: Escopo): Promise<DadosGmv> {
  const f = (c: string) => `IFNULL(SUM(CAST(${c} AS FLOAT64)), 0)`;
  const [linhas, fora, ult] = await Promise.all([
    consultar<GmvFontes & { per: string }>(
      `WITH base AS (SELECT DISTINCT creator_usuario FROM ${tabela("macro_lives")})
       SELECT ${PER} AS per,
         ${f("gmv_atribuido")} AS gmv, ${f("gmv_atribuido_live")} AS gmv_live, ${f("gmv_atribuido_video")} AS gmv_video,
         ${f("gmv_atribuido_cartao")} AS gmv_cartao, ${f("gmv_direto")} AS gmv_direto,
         IFNULL(SUM(pedidos_atribuidos), 0) AS pedidos, IFNULL(SUM(itens_atribuidos), 0) AS itens,
         COUNT(DISTINCT IF(gmv_atribuido > 0, creator_usuario, NULL)) AS contas,
         IFNULL(SUM(IF(creator_usuario NOT IN (SELECT creator_usuario FROM base), CAST(gmv_atribuido_live AS FLOAT64), 0)), 0) AS gmv_live_fora_base
       FROM ${tabela("vw_produto_diario")}
       WHERE ${NOS_DOIS} AND ${FILTRO_ESCOPO}
       GROUP BY per`,
      params(p, e),
    ),
    consultar<{ conta: string; nome: string; gmv_live: number }>(
      `SELECT creator_usuario AS conta, ANY_VALUE(creator_nome) AS nome, SUM(CAST(gmv_atribuido_live AS FLOAT64)) AS gmv_live
       FROM ${tabela("vw_produto_diario")}
       WHERE data BETWEEN DATE(@de) AND DATE(@ate) AND ${FILTRO_ESCOPO}
         AND creator_usuario NOT IN (SELECT DISTINCT creator_usuario FROM ${tabela("macro_lives")})
       GROUP BY 1 HAVING gmv_live > 0 ORDER BY gmv_live DESC`,
      params(p, e),
    ),
    consultar<{ ate: string | null }>(`SELECT CAST(MAX(data) AS STRING) AS ate FROM ${tabela("vw_produto_diario")}`),
  ]);
  const pega = (k: string) => ({ ...GMV_VAZIO, ...(linhas.find((l) => l.per === k) ?? {}) });
  const [atual, anterior] = ocultar([pega("atual"), pega("anterior")], e);
  return { atual, anterior, foraBase: ocultar(fora, e), ate: ult[0]?.ate ?? null };
}

export type ResumoVideos = {
  visualizacoes: number;
  gmv: number;
  itens: number;
  videos: number;
  videos_com_venda: number;
  contas: number;
  interacoes: number;
};
const VIDEO_VAZIO: ResumoVideos = { visualizacoes: 0, gmv: 0, itens: 0, videos: 0, videos_com_venda: 0, contas: 0, interacoes: 0 };

/** Vídeos das contas no período (Análise de vídeo, métricas do dia somadas). */
export async function videos(p: Periodo, e: Escopo): Promise<{ atual: ResumoVideos; anterior: ResumoVideos }> {
  const linhas = await consultar<ResumoVideos & { per: string }>(
    `SELECT ${PER} AS per,
       IFNULL(SUM(visualizacoes), 0) AS visualizacoes,
       IFNULL(SUM(CAST(gmv_atribuido AS FLOAT64)), 0) AS gmv,
       IFNULL(SUM(itens_atribuidos), 0) AS itens,
       COUNT(DISTINCT IF(visualizacoes > 0, chave, NULL)) AS videos,
       COUNT(DISTINCT IF(gmv_atribuido > 0, chave, NULL)) AS videos_com_venda,
       COUNT(DISTINCT IF(visualizacoes > 0, creator_usuario, NULL)) AS contas,
       IFNULL(SUM(IFNULL(curtidas, 0) + IFNULL(comentarios, 0) + IFNULL(compartilhamentos, 0)), 0) AS interacoes
     FROM ${tabela("vw_video_diario")}
     WHERE ${NOS_DOIS} AND ${FILTRO_ESCOPO}
     GROUP BY per`,
    params(p, e),
  );
  const pega = (k: string) => ({ ...VIDEO_VAZIO, ...(linhas.find((l) => l.per === k) ?? {}) });
  const [atual, anterior] = ocultar([pega("atual"), pega("anterior")], e);
  return { atual, anterior };
}

export type ResumoLojas = { gmv: number; gmv_real: number; gmv_afiliados: number; reembolsos: number; itens: number; lojas: number };
const LOJAS_VAZIO: ResumoLojas = { gmv: 0, gmv_real: 0, gmv_afiliados: 0, reembolsos: 0, itens: 0, lojas: 0 };

/**
 * Total das lojas (todas as origens de venda, não só a agência). Sem recorte por conta: o export da loja não traz o @,
 * então só faz sentido sem filtro de shopping/marca.
 */
export async function totalLojas(p: Periodo): Promise<{ atual: ResumoLojas; anterior: ResumoLojas }> {
  const linhas = await consultar<ResumoLojas & { per: string }>(
    `SELECT ${PER} AS per,
       IFNULL(SUM(CAST(gmv AS FLOAT64)), 0) AS gmv,
       IFNULL(SUM(CAST(gmv_real AS FLOAT64)), 0) AS gmv_real,
       IFNULL(SUM(CAST(gmv_afiliados AS FLOAT64)), 0) AS gmv_afiliados,
       IFNULL(SUM(CAST(reembolsos AS FLOAT64)), 0) AS reembolsos,
       IFNULL(SUM(itens_vendidos), 0) AS itens,
       COUNT(DISTINCT IF(gmv > 0, loja_nome, NULL)) AS lojas
     FROM ${tabela("vw_shop_diario")}
     WHERE ${NOS_DOIS}
     GROUP BY per`,
    { de: p.de, ate: p.ate, ant_de: p.anteriorDe, ant_ate: p.anteriorAte },
  );
  const pega = (k: string) => ({ ...LOJAS_VAZIO, ...(linhas.find((l) => l.per === k) ?? {}) });
  return { atual: pega("atual"), anterior: pega("anterior") };
}
