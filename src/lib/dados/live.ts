import "server-only";
import { consultar, tabela } from "@/lib/bq/cliente";
import type { Periodo } from "@/lib/periodo";
import { ocultar, type Escopo } from "./macro";

// Painel da LIVE (vw_lives e vw_live_*): uma coleta por live; `cliente` = creator_usuario; `data` = data de SP.
const FILTRO = "data BETWEEN DATE(@de) AND DATE(@ate) AND (@todos OR cliente IN UNNEST(@creators))";
const params = (p: Periodo, e: Escopo) => ({ de: p.de, ate: p.ate, todos: e.todos, creators: e.creators });

/** Quantas lives do período já têm o Painel da LIVE coletado. */
export async function cobertura(p: Periodo, e: Escopo): Promise<number> {
  const [l] = await consultar<{ lives: number }>(`SELECT COUNT(*) AS lives FROM ${tabela("vw_lives")} WHERE ${FILTRO}`, params(p, e));
  return l?.lives ?? 0;
}

export type LinhaCanal = { canal: string; canal_pai: string | null; lives: number; gmv: number; impressoes: number; visualizacoes: number };

/** Origem do tráfego: canais principais (canal_pai nulo) e subcanais. */
export async function trafego(p: Periodo, e: Escopo): Promise<LinhaCanal[]> {
  return consultar<LinhaCanal>(
    `SELECT canal, canal_pai, COUNT(DISTINCT room_id) AS lives,
            IFNULL(SUM(CAST(gmv AS FLOAT64)), 0) AS gmv,
            IFNULL(SUM(impressoes), 0) AS impressoes,
            IFNULL(SUM(visualizacoes), 0) AS visualizacoes
     FROM ${tabela("vw_live_trafego")} WHERE ${FILTRO}
     GROUP BY canal, canal_pai ORDER BY gmv DESC`,
    params(p, e),
  ).then((l) => ocultar(l, e));
}

export type LinhaSeguidores = { grupo: string; gmv: number; pedidos: number; compradores: number; espectadores: number };

/** Vendas por relação com o perfil: não seguidores, novos seguidores, já seguiam. */
export async function seguidores(p: Periodo, e: Escopo): Promise<LinhaSeguidores[]> {
  return consultar<LinhaSeguidores>(
    `SELECT grupo, IFNULL(SUM(CAST(gmv AS FLOAT64)), 0) AS gmv, IFNULL(SUM(pedidos), 0) AS pedidos,
            IFNULL(SUM(compradores), 0) AS compradores, IFNULL(SUM(espectadores), 0) AS espectadores
     FROM ${tabela("vw_live_seguidores")} WHERE ${FILTRO}
     GROUP BY grupo ORDER BY gmv DESC`,
    params(p, e),
  ).then((l) => ocultar(l, e));
}

export type LinhaGmvMax = {
  gmv_max: boolean; lives: number; gmv: number; horas: number; espectadores: number; visualizacoes: number;
  itens: number; custo_ads: number; lives_com_custo: number; gmv_com_custo: number;
};

/** Lives com e sem GMV Max (anúncio automático do TikTok Shop). */
export async function gmvMax(p: Periodo, e: Escopo): Promise<LinhaGmvMax[]> {
  return consultar<LinhaGmvMax>(
    `SELECT IFNULL(gmv_max, FALSE) AS gmv_max, COUNT(*) AS lives,
            IFNULL(SUM(CAST(gmv AS FLOAT64)), 0) AS gmv, IFNULL(SUM(horas), 0) AS horas,
            IFNULL(SUM(espectadores), 0) AS espectadores, IFNULL(SUM(visualizacoes), 0) AS visualizacoes,
            IFNULL(SUM(itens), 0) AS itens,
            IFNULL(SUM(CAST(custo_ads AS FLOAT64)), 0) AS custo_ads, COUNTIF(custo_ads IS NOT NULL) AS lives_com_custo,
            IFNULL(SUM(IF(custo_ads IS NOT NULL, CAST(gmv AS FLOAT64), 0)), 0) AS gmv_com_custo
     FROM ${tabela("vw_lives")} WHERE ${FILTRO}
     GROUP BY 1`,
    params(p, e),
  ).then((l) => ocultar(l, e));
}

export type LinhaProduto = {
  produto_id: string; nome: string; lives: number; gmv: number; itens: number; impressoes: number; cliques: number;
  carrinho: number; vezes_fixado: number; min_fixado: number; ctr: number | null; conversao: number | null; ultima_data: string;
};

/** Produtos vendidos nas lives do período. CTR e conversão ponderados pela base de cada live. */
export async function produtos(p: Periodo, e: Escopo): Promise<LinhaProduto[]> {
  return consultar<LinhaProduto>(
    `SELECT produto_id,
            ARRAY_AGG(nome ORDER BY data DESC LIMIT 1)[OFFSET(0)] AS nome,
            COUNT(DISTINCT room_id) AS lives,
            IFNULL(SUM(CAST(gmv AS FLOAT64)), 0) AS gmv,
            IFNULL(SUM(itens), 0) AS itens,
            IFNULL(SUM(impressoes), 0) AS impressoes,
            IFNULL(SUM(cliques), 0) AS cliques,
            IFNULL(SUM(carrinho), 0) AS carrinho,
            IFNULL(SUM(vezes_fixado), 0) AS vezes_fixado,
            IFNULL(SUM(min_fixado), 0) AS min_fixado,
            SAFE_DIVIDE(SUM(ctr * impressoes), SUM(IF(ctr IS NULL, 0, impressoes))) AS ctr,
            SAFE_DIVIDE(SUM(conversao * cliques), SUM(IF(conversao IS NULL, 0, cliques))) AS conversao,
            CAST(MAX(data) AS STRING) AS ultima_data
     FROM ${tabela("vw_live_produtos")} WHERE ${FILTRO}
     GROUP BY produto_id
     ORDER BY ${e.valores ? "gmv" : "itens"} DESC`,
    params(p, e),
  ).then((l) => ocultar(l, e));
}

export type LinhaPublico = { perfil: string; dimensao: string; categoria: string; qtd: number; parte: number };

/**
 * Perfil do público somado entre lives. A Região vem só em %, e só das principais regiões:
 * a quantidade é estimada pelo total do perfil na live (soma do Gênero), e a parte é sobre o total, não sobre o top.
 */
export async function publico(p: Periodo, e: Escopo): Promise<LinhaPublico[]> {
  return consultar<LinhaPublico>(
    `WITH b AS (SELECT room_id, perfil, dimensao, categoria, qtd, pct FROM ${tabela("vw_live_publico")} WHERE ${FILTRO}),
     tot AS (SELECT room_id, perfil, SUM(qtd) AS total FROM b WHERE dimensao = 'Gênero' GROUP BY 1, 2 HAVING total > 0),
     est AS (SELECT b.perfil, b.dimensao, b.categoria, b.room_id, t.total, COALESCE(b.qtd, b.pct * t.total) AS q
             FROM b JOIN tot t USING (room_id, perfil)),
     den AS (SELECT perfil, dimensao, SUM(total) AS d FROM (SELECT DISTINCT room_id, perfil, dimensao, total FROM est) GROUP BY 1, 2)
     SELECT perfil, dimensao, categoria, SUM(q) AS qtd, SAFE_DIVIDE(SUM(q), ANY_VALUE(d)) AS parte
     FROM est JOIN den USING (perfil, dimensao)
     GROUP BY 1, 2, 3
     ORDER BY 1, 2, qtd DESC`,
    params(p, e),
  ).then((l) => ocultar(l, e));
}
