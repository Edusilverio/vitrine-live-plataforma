// Monta KPIs das telas a partir do catálogo (src/lib/metricas.ts): nome, formato, direção e definição vêm de lá.
import type { ReactNode } from "react";
import type { Formato } from "./formato";
import { metrica, type Agregado } from "./metricas";

export type ItemKpi = {
  id: string;
  rotulo: string;
  valor: number | null;
  anterior: number | null;
  formato: Formato;
  melhor: "maior" | "menor" | "neutro";
  ajuda: string;
  rodape?: ReactNode;
  /** Sem período anterior para comparar (ex.: dados do Painel da LIVE). */
  semComparacao?: boolean;
};

/** Valor de uma métrica do catálogo num agregado. */
export function valor(id: string, a: Agregado): number | null {
  const m = metrica(id);
  if (!m.calcular) throw new Error(`Métrica sem cálculo no painel: ${id}`);
  return m.calcular(a);
}

export function kpi(id: string, atual: Agregado, anterior: Agregado, extra: Partial<ItemKpi> = {}): ItemKpi {
  const m = metrica(id);
  return {
    id,
    rotulo: m.nome,
    valor: valor(id, atual),
    anterior: valor(id, anterior),
    formato: m.formato,
    melhor: m.melhor,
    ajuda: m.definicao,
    ...extra,
  };
}

/** Pontos do gráfico de evolução: uma coluna por métrica pedida. */
export function pontosEvolucao(pontos: (Agregado & { data: string })[], ids: string[]) {
  return pontos.map((p) => {
    const linha: { data: string } & Record<string, number | string | null> = { data: p.data };
    for (const id of ids) linha[id] = valor(id, p);
    return linha;
  });
}

/** Abas do gráfico de evolução (rótulo curto opcional). */
export function opcoesEvolucao(ids: string[], rotulos: Record<string, string> = {}) {
  return ids.map((id) => ({ chave: id, rotulo: rotulos[id] ?? metrica(id).nome, formato: metrica(id).formato }));
}
