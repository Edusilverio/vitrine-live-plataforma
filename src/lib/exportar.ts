// Exportação das páginas (navegador): junta o que a página mostra (KPIs e tabelas completas) num .xlsx.
// Os dados já vêm filtrados pelo servidor (escopo do usuário, filtro de shopping, valores ocultos).

import type { Formato } from "./formato";
import { gerarXlsx, serialData, type Celula, type Planilha } from "./xlsx";

export type ColunaExport = { chave: string; rotulo: string; formato?: Formato | "texto" | "data" | "variacao" };
export type TabelaExport = { titulo?: string; colunas: ColunaExport[]; linhas: Record<string, unknown>[] };

// Tabelas registradas pelos componentes montados (TabelaDados, gráficos, DadosExportaveis).
const registro = new Map<string, TabelaExport>();
export function registrar(id: string, t: TabelaExport) { registro.set(id, t); }
export function remover(id: string) { registro.delete(id); }

/** Atributo com o valor bruto de um KPI, lido na exportação (o texto da tela é formatado). */
export type KpiExport = { rotulo: string; valor: number | null; anterior?: number | null; formato: Formato };
export const attrKpi = (k: KpiExport) => ({ "data-exportar-kpi": JSON.stringify(k) });

function celula(v: unknown, f?: ColunaExport["formato"]): Celula {
  if (v === null || v === undefined) return null;
  if (f === "data") { const s = serialData(String(v)); return s === null ? String(v) : { v: s, f: "data" }; }
  if (f === "texto" || f === undefined) return typeof v === "number" ? v : String(v);
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return { v: n, f: f === "variacao" ? "pct" : f };
}

const limpar = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** Lê a página atual e monta as planilhas: Resumo (KPIs) + uma aba por tabela. */
type PlanilhaCab = Planilha & { cabecalho: number };

export function coletarPagina(): { nome: string; planilhas: PlanilhaCab[] } {
  const main = document.querySelector("main") ?? document.body;
  const titulo = limpar(main.querySelector("[data-exportar-pagina]")?.getAttribute("data-exportar-pagina"))
    || limpar(main.querySelector("h1")?.textContent) || "Vitrine Live";
  const subtitulo = limpar(main.querySelector("h1 + p")?.textContent);
  const filtro = main.querySelector<HTMLSelectElement>("select[data-filtro-grupo]");
  const filtroTxt = filtro ? limpar(filtro.selectedOptions[0]?.textContent) : "";

  // Resumo: cabeçalho da página + KPIs.
  const resumo: Celula[][] = [[titulo], [subtitulo], ...(filtroTxt ? [["Shopping ou marca: " + filtroTxt]] : []),
    ["Exportado em " + new Date().toLocaleString("pt-BR")], []];
  const linhaCab = resumo.length;
  const kpis = [...main.querySelectorAll<HTMLElement>("[data-exportar-kpi]")].map((e) => JSON.parse(e.dataset.exportarKpi!) as KpiExport);
  const vistos = new Set<string>();
  if (kpis.length) {
    resumo.push(["Indicador", "Valor", "Período anterior", "Variação"]);
    for (const k of kpis) {
      if (vistos.has(k.rotulo)) continue;
      vistos.add(k.rotulo);
      const variacao = k.anterior && k.valor !== null ? k.valor / k.anterior - 1 : null;
      resumo.push([k.rotulo, celula(k.valor, k.formato), celula(k.anterior ?? null, k.formato), celula(variacao, "pct")]);
    }
  }
  const planilhas: PlanilhaCab[] = [{ nome: "Resumo", linhas: resumo, larguras: [42, 18, 18, 12], cabecalho: kpis.length ? linhaCab : -1 }];

  // Tabelas registradas, na ordem em que aparecem; depois as tabelas HTML simples (texto da tela).
  for (const el of main.querySelectorAll<HTMLElement>("[data-exportar], table")) {
    if (el.tagName === "TABLE" && el.closest("[data-exportar]")) continue;
    const nomeAba = limpar(el.dataset.exportarTitulo) || limpar(el.closest("section")?.querySelector("h2")?.textContent) || "Tabela";
    if (el.tagName !== "TABLE") {
      const t = registro.get(el.dataset.exportar!);
      if (!t) continue;
      planilhas.push({
        nome: t.titulo || nomeAba,
        linhas: [t.colunas.map((c) => c.rotulo), ...t.linhas.map((l) => t.colunas.map((c) => celula(l[c.chave], c.formato)))],
        larguras: t.colunas.map((c) => (c.formato === "texto" || !c.formato ? 32 : 14)),
        cabecalho: 0,
      });
    } else {
      const linhas = [...el.querySelectorAll("tr")].map((tr) => [...tr.querySelectorAll("th,td")].map((td) => limpar(td.textContent)));
      if (linhas.length > 1) planilhas.push({ nome: nomeAba, linhas: linhas.filter((l) => l.some(Boolean)), cabecalho: 0 });
    }
  }
  return { nome: titulo, planilhas };
}

/** Bytes do .xlsx da página atual. */
export function xlsxDaPagina(): { nome: string; arquivo: string; bytes: Uint8Array } {
  const { nome, planilhas } = coletarPagina();
  const cab = planilhas.map((p) => p.cabecalho);
  const data = new Date().toISOString().slice(0, 10);
  const arquivo = `Vitrine Live - ${nome.replace(/[\\/:*?"<>|]/g, "")} - ${data}.xlsx`;
  return { nome, arquivo, bytes: gerarXlsx(planilhas, cab) };
}
