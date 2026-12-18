import "server-only";
import { consultar, tabela } from "@/lib/bq/cliente";
import type { Periodo } from "@/lib/periodo";

export type LinhaLoja = {
  loja: string;
  gmv: number;
  gmv_live: number;
  gmv_video: number;
  gmv_cartao: number;
  gmv_afiliados: number;
  gmv_real: number;
  reembolsos: number;
  itens: number;
  impressoes: number;
  visitantes: number;
  /** Taxa de conversão ponderada por visitantes. */
  conversao: number | null;
};

export type DadosLojas = {
  /** "diario" = soma dos dias do período; "export" = export de período mais recente (enquanto o diário não carrega). */
  fonte: "diario" | "export" | "vazio";
  de: string | null;
  ate: string | null;
  lojas: LinhaLoja[];
};

const COLUNAS = `
  IFNULL(SUM(CAST(gmv AS FLOAT64)), 0) AS gmv,
  IFNULL(SUM(CAST(gmv_live AS FLOAT64)), 0) AS gmv_live,
  IFNULL(SUM(CAST(gmv_video AS FLOAT64)), 0) AS gmv_video,
  IFNULL(SUM(CAST(gmv_cartao AS FLOAT64)), 0) AS gmv_cartao,
  IFNULL(SUM(CAST(gmv_afiliados AS FLOAT64)), 0) AS gmv_afiliados,
  IFNULL(SUM(CAST(gmv AS FLOAT64) - IFNULL(CAST(gmv_afiliados AS FLOAT64), 0)), 0) AS gmv_real,
  IFNULL(SUM(CAST(reembolsos AS FLOAT64)), 0) AS reembolsos,
  IFNULL(SUM(itens_vendidos), 0) AS itens,
  IFNULL(SUM(impressoes), 0) AS impressoes,
  IFNULL(SUM(media_visitantes), 0) AS visitantes,
  SAFE_DIVIDE(SUM(taxa_conversao * media_visitantes), SUM(IF(taxa_conversao IS NULL, 0, media_visitantes))) AS conversao`;

/**
 * Lojas no período. Usa vw_shop_diario quando há dias carregados no período;
 * enquanto a carga diária não existe, cai para o export de período mais recente.
 */
export async function lojas(p: Periodo): Promise<DadosLojas> {
  const diario = await consultar<LinhaLoja & { dias: number; de: string; ate: string }>(
    `SELECT loja_nome AS loja, ${COLUNAS}
     FROM ${tabela("vw_shop_diario")}
     WHERE data BETWEEN DATE(@de) AND DATE(@ate)
     GROUP BY loja_nome ORDER BY gmv DESC`,
    { de: p.de, ate: p.ate },
  );
  if (diario.length) return { fonte: "diario", de: p.de, ate: p.ate, lojas: diario };

  const exp = await consultar<LinhaLoja & { de: string; ate: string }>(
    `WITH ultimo AS (
       SELECT periodo_inicio, periodo_fim FROM ${tabela("shop_lojas")}
       WHERE periodo_fim > periodo_inicio
       ORDER BY exportado_em DESC LIMIT 1
     ),
     linhas AS (
       SELECT s.* FROM ${tabela("shop_lojas")} s JOIN ultimo u USING (periodo_inicio, periodo_fim)
       QUALIFY ROW_NUMBER() OVER (PARTITION BY loja_nome ORDER BY exportado_em DESC) = 1
     )
     SELECT loja_nome AS loja, CAST(ANY_VALUE(periodo_inicio) AS STRING) AS de, CAST(ANY_VALUE(periodo_fim) AS STRING) AS ate, ${COLUNAS}
     FROM linhas GROUP BY loja_nome ORDER BY gmv DESC`,
  );
  if (!exp.length) return { fonte: "vazio", de: null, ate: null, lojas: [] };
  return { fonte: "export", de: exp[0].de, ate: exp[0].ate, lojas: exp };
}
