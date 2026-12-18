// Gerador mínimo de .pptx (PowerPoint, 16:9) a partir do Markdown dos relatórios com IA, sem dependências.
// Capa + um slide por seção "## " (com continuação quando não cabe). Texto, listas, tabelas nativas (editáveis) e
// gráficos desenhados com formas (barras e linhas). O mesmo arquivo vira Google Apresentações pelo Drive.

import { zipSemCompressao } from "./xlsx";

const W = 12_192_000, H = 6_858_000, POL = 914_400;
const M = Math.round(0.55 * POL);
const COR = { marca: "2b2f77", destaque: "ff7a59", tinta: "1c1f33", tinta2: "5d6075", tinta3: "8c8fa3", borda: "e3e4ec", fundo: "f6f6fa", branco: "FFFFFF" };
const SERIES = ["00A88A", "257DE0", "FF4399", "E9A100"];
const FONTE = "Arial";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

// ---------- Markdown → blocos ----------
type Serie = { chave: string; rotulo?: string; formato?: string };
type Grafico = { tipo?: string; titulo?: string; x?: string; series?: Serie[]; dados?: Record<string, unknown>[] };
type Bloco =
  | { k: "h3"; t: string } | { k: "p"; t: string } | { k: "li"; t: string; n?: number; nivel: number } | { k: "cont"; t: string; nivel: number }
  | { k: "tabela"; cab: string[]; linhas: string[][] } | { k: "grafico"; g: Grafico };
type Secao = { titulo: string; blocos: Bloco[] };

/** Desenho com caracteres (caixas, setas) e LaTeX não cabem num slide: fica só o texto. */
const semDesenho = (s: string) => s.replace(/[\u2500-\u259F\u25B2-\u25BC\u25C0-\u25C4►▶◀]/g, " ").replace(/\s{2,}/g, " · ").replace(/^[\s·]+|[\s·]+$/g, "");
const semLatex = (s: string) => s.replace(/\$\$?/g, "").replace(/\\text\{([^}]*)\}/g, "$1").replace(/\\%/g, "%").replace(/\\(times|cdot)/g, "×").replace(/\\div/g, "÷").replace(/\\[a-z]+\s?/gi, "");

function ler(md: string): { titulo: string; subtitulo: string; secoes: Secao[] } {
  const ls = md.replace(/\r/g, "").split("\n").map((l) => (/\$\$|\\text\{/.test(l) ? semLatex(l) : l));
  let titulo = "", subtitulo = "";
  const secoes: Secao[] = [];
  let atual: Secao | null = null;
  const por = (b: Bloco) => { if (!atual) { atual = { titulo: "Resumo", blocos: [] }; secoes.push(atual); } atual.blocos.push(b); };
  const cel = (l: string) => l.trim().replace(/^\||(?<!\\)\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i];
    const cerca = l.match(/^```\s*(\w*)/);
    if (cerca) {
      const corpo: string[] = [];
      for (i++; i < ls.length && !ls[i].startsWith("```"); i++) corpo.push(ls[i]);
      if (cerca[1] === "grafico") { try { por({ k: "grafico", g: JSON.parse(corpo.join("\n")) }); } catch { /* gráfico inválido fica de fora */ } }
      else for (const t of corpo.map(semDesenho).filter(Boolean)) por({ k: "p", t });
      continue;
    }
    let m: RegExpMatchArray | null;
    if ((m = l.match(/^#\s+(.*)/)) && !titulo) { titulo = m[1]; continue; }
    if ((m = l.match(/^##\s+(.*)/))) { atual = { titulo: m[1], blocos: [] }; secoes.push(atual); continue; }
    if ((m = l.match(/^#{3,6}\s+(.*)/))) { por({ k: "h3", t: m[1] }); continue; }
    if (/^\s*\|/.test(l) && /^\s*\|?\s*:?-{2,}/.test(ls[i + 1] ?? "")) {
      const cab = cel(l); const linhas: string[][] = [];
      for (i += 2; i < ls.length && /^\s*\|/.test(ls[i]); i++) linhas.push(cel(ls[i]));
      i--;
      por({ k: "tabela", cab, linhas });
      continue;
    }
    if ((m = l.match(/^(\s*)(?:[-*•]|(\d+)[.)])\s+(.*)/))) { por({ k: "li", t: m[3], n: m[2] ? Number(m[2]) : undefined, nivel: Math.min(2, Math.floor(m[1].replace(/\t/g, "  ").length / 2)) }); continue; }
    // Linha recuada logo abaixo de um item (ex.: "fórmula: ...") continua o item, sem marcador.
    const ult = atual ? (atual as Secao).blocos.at(-1) : undefined;
    if (/^\s+\S/.test(l) && ult && (ult.k === "li" || ult.k === "cont")) { por({ k: "cont", t: l.trim(), nivel: ult.nivel }); continue; }
    if (!l.trim() || /^\s*(---|\*\*\*)\s*$/.test(l)) continue;
    if (!secoes.length && !atual && titulo && !subtitulo && /^[*_].*[*_]$/.test(l.trim())) { subtitulo = l.trim().replace(/^[*_]+|[*_]+$/g, ""); continue; }
    por({ k: "p", t: l.trim() });
  }
  return { titulo: titulo || "Relatório", subtitulo, secoes };
}

// ---------- texto com negrito/itálico ----------
type Estilo = { sz: number; cor?: string; b?: boolean; i?: boolean };
function runs(s: string, e: Estilo) {
  const out: string[] = [];
  const re = /(\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_|`([^`]+)`)/g;
  let i = 0, m: RegExpExecArray | null;
  const r = (t: string, b = e.b, it = e.i) => t && out.push(`<a:r><a:rPr lang="pt-BR" sz="${e.sz * 100}"${b ? ' b="1"' : ""}${it ? ' i="1"' : ""} dirty="0"><a:solidFill><a:srgbClr val="${e.cor ?? COR.tinta}"/></a:solidFill><a:latin typeface="${FONTE}"/><a:cs typeface="${FONTE}"/></a:rPr><a:t>${esc(t)}</a:t></a:r>`);
  while ((m = re.exec(s))) {
    r(s.slice(i, m.index));
    if (m[2]) r(m[2], true); else if (m[3] || m[4]) r(m[3] || m[4], e.b, true); else r(m[5]);
    i = m.index + m[0].length;
  }
  r(s.slice(i));
  return out.join("") || `<a:endParaRPr lang="pt-BR" sz="${e.sz * 100}"/>`;
}
function par(s: string, e: Estilo, o: { bullet?: string; alinhar?: "l" | "r" | "ctr"; antes?: number; nivel?: number; recuo?: number } = {}) {
  const ppr = o.bullet
    ? `<a:pPr marL="${285750 * (1 + (o.nivel ?? 0))}" indent="-285750"${o.alinhar ? ` algn="${o.alinhar}"` : ""}><a:spcBef><a:spcPts val="${o.antes ?? 400}"/></a:spcBef><a:buClr><a:srgbClr val="${COR.marca}"/></a:buClr>${o.bullet === "•" || o.bullet === "–" ? `<a:buFont typeface="Arial"/><a:buChar char="${o.bullet}"/>` : `<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"/>`}</a:pPr>`
    : `<a:pPr${o.recuo ? ` marL="${o.recuo}" indent="0"` : ""}${o.alinhar ? ` algn="${o.alinhar}"` : ""}><a:spcBef><a:spcPts val="${o.antes ?? 600}"/></a:spcBef><a:buNone/></a:pPr>`;
  return `<a:p>${ppr}${runs(s, e)}</a:p>`;
}

// ---------- formas ----------
class Slide {
  partes: string[] = [];
  id = 2;
  fundo?: string;
  constructor(fundo?: string) { this.fundo = fundo; }
  caixa(x: number, y: number, w: number, h: number, paragrafos: string, o: { fundo?: string; ancora?: "t" | "ctr" | "b"; borda?: string; ins?: number; auto?: boolean } = {}) {
    const ins = o.ins ?? 45720;
    this.partes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="Texto ${this.id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm><a:prstGeom prst="${o.fundo ? "roundRect" : "rect"}"><a:avLst>${o.fundo ? '<a:gd name="adj" fmla="val 8000"/>' : ""}</a:avLst></a:prstGeom>${o.fundo ? `<a:solidFill><a:srgbClr val="${o.fundo}"/></a:solidFill>` : "<a:noFill/>"}${o.borda ? `<a:ln w="9525"><a:solidFill><a:srgbClr val="${o.borda}"/></a:solidFill></a:ln>` : ""}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="${ins}" tIns="${ins}" rIns="${ins}" bIns="${ins}" anchor="${o.ancora ?? "t"}">${o.auto === false ? "" : "<a:normAutofit/>"}</a:bodyPr><a:lstStyle/>${paragrafos}</p:txBody></p:sp>`);
  }
  retangulo(x: number, y: number, w: number, h: number, cor: string) {
    if (w <= 0 || h <= 0) return;
    this.partes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="Forma ${this.id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.max(1, Math.round(w))}" cy="${Math.max(1, Math.round(h))}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${cor}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`);
  }
  linha(pts: [number, number][], cor: string, larg = 28575) {
    if (pts.length < 2) return;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x0), h = Math.max(1, Math.max(...ys) - y0);
    const p = pts.map(([x, y], i) => `<a:${i ? "lnTo" : "moveTo"}><a:pt x="${Math.round(x - x0)}" y="${Math.round(y - y0)}"/></a:${i ? "lnTo" : "moveTo"}>`).join("");
    this.partes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id++}" name="Linha ${this.id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x0)}" y="${Math.round(y0)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${Math.round(w)}" h="${Math.round(h)}" fill="none">${p}</a:path></a:pathLst></a:custGeom><a:noFill/><a:ln w="${larg}" cap="rnd"><a:solidFill><a:srgbClr val="${cor}"/></a:solidFill><a:round/></a:ln></p:spPr></p:sp>`);
  }
  tabela(x: number, y: number, w: number, cab: string[], linhas: string[][], alturaLinha: number) {
    const n = cab.length;
    const largs = larguras(cab, linhas, w);
    const num = cab.map((_, j) => linhas.length > 0 && linhas.every((r) => /^[-–+]?\s*(R\$|EUR|US\$)?\s*[-–+]?[\d.,]+\s*(%|mil|mi|k|h|min|pp|x)?$|^[-–—]$/i.test((r[j] ?? "").replace(/\*/g, "").trim())));
    const celula = (t: string, j: number, topo: boolean, zebra: boolean) =>
      `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${par(t, { sz: 11, cor: topo ? COR.branco : COR.tinta, b: topo }, { alinhar: num[j] ? "r" : "l", antes: 0 })}</a:txBody><a:tcPr marL="91440" marR="91440" marT="45720" marB="45720" anchor="ctr"><a:lnB w="6350"><a:solidFill><a:srgbClr val="${COR.borda}"/></a:solidFill></a:lnB><a:solidFill><a:srgbClr val="${topo ? COR.marca : zebra ? COR.fundo : COR.branco}"/></a:solidFill></a:tcPr></a:tc>`;
    const tr = (r: string[], topo: boolean, k: number) => `<a:tr h="${alturaLinha}">${Array.from({ length: n }, (_, j) => celula(r[j] ?? "", j, topo, k % 2 === 1)).join("")}</a:tr>`;
    this.partes.push(`<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${this.id++}" name="Tabela ${this.id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${alturaLinha * (linhas.length + 1)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${largs.map((l) => `<a:gridCol w="${l}"/>`).join("")}</a:tblGrid>${tr(cab, true, 0)}${linhas.map((r, k) => tr(r, false, k)).join("")}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`);
  }
  xml() {
    const bg = this.fundo ? `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${this.fundo}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>` : "";
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld>${bg}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${this.partes.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  }
}

function larguras(cab: string[], linhas: string[][], w: number) {
  const tam = cab.map((c, j) => Math.min(40, Math.max(6, c.length, ...linhas.map((r) => (r[j] ?? "").replace(/\*/g, "").length))));
  const soma = tam.reduce((a, b) => a + b, 0);
  const l = tam.map((t) => Math.floor((t / soma) * w));
  l[l.length - 1] += Math.round(w) - l.reduce((a, b) => a + b, 0);
  return l;
}

const fmtNum = (v: number, f?: string) => {
  if (!Number.isFinite(v)) return "–";
  if (f === "pct") return (v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
  const a = Math.abs(v);
  const c = a >= 1e6 ? (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi" : a >= 1e4 ? (v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil" : v.toLocaleString("pt-BR", { maximumFractionDigits: f === "brl" ? 2 : 1 });
  return f === "brl" ? "R$ " + c : c;
};
const curto = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const rotuloX = (v: unknown) => { const s = String(v ?? ""); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8)}/${s.slice(5, 7)}` : s; };

function desenharGrafico(sl: Slide, g: Grafico, x: number, y: number, w: number, h: number) {
  const series = (g.series ?? []).slice(0, 4), cx = g.x ?? "x";
  const dados = (g.dados ?? []).slice(0, 31);
  if (!series.length || !dados.length) return;
  const f = series[0].formato;
  let topo = y;
  if (g.titulo) { sl.caixa(x, y, w, 0.4 * POL, par(g.titulo, { sz: 13, b: true }, { antes: 0 }), { auto: false, ins: 0 }); topo += 0.42 * POL; }
  if (series.length > 1) {
    const leg = series.map((s, i) => `<a:r><a:rPr lang="pt-BR" sz="1000" dirty="0"><a:solidFill><a:srgbClr val="${SERIES[i]}"/></a:solidFill><a:latin typeface="${FONTE}"/></a:rPr><a:t>■ </a:t></a:r><a:r><a:rPr lang="pt-BR" sz="1000" dirty="0"><a:solidFill><a:srgbClr val="${COR.tinta2}"/></a:solidFill><a:latin typeface="${FONTE}"/></a:rPr><a:t>${esc((s.rotulo ?? s.chave) + "    ")}</a:t></a:r>`).join("");
    sl.caixa(x, topo, w, 0.3 * POL, `<a:p><a:pPr><a:buNone/></a:pPr>${leg}</a:p>`, { auto: false, ins: 0 });
    topo += 0.32 * POL;
  }
  const rotH = 0.32 * POL, valH = 0.24 * POL;
  const plotY = topo + valH, plotH = y + h - rotH - plotY, plotX = x + 0.1 * POL, plotW = w - 0.2 * POL;
  const val = (d: Record<string, unknown>, s: Serie) => Number(d[s.chave] ?? 0) || 0;
  const max = Math.max(...dados.flatMap((d) => series.map((s) => val(d, s))), 0) || 1;
  const n = dados.length;
  sl.retangulo(plotX, plotY + plotH, plotW, 9525, "cfd1dc"); // linha de base
  const passo = Math.max(1, Math.ceil(n / 12));
  if (g.tipo === "linhas") {
    const px = (i: number) => plotX + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
    const py = (v: number) => plotY + plotH - (Math.max(0, v) / max) * plotH;
    series.forEach((s, j) => {
      sl.linha(dados.map((d, i) => [px(i), py(val(d, s))]), SERIES[j]);
      if (n <= 12) dados.forEach((d, i) => sl.caixa(px(i) - 0.5 * POL, py(val(d, s)) - valH - 0.04 * POL, POL, valH, par(fmtNum(val(d, s), f), { sz: 9, cor: COR.tinta2 }, { alinhar: "ctr", antes: 0 }), { auto: false, ins: 0 }));
    });
    dados.forEach((d, i) => { if (i % passo === 0 || i === n - 1) sl.caixa(px(i) - 0.5 * POL, plotY + plotH + 0.04 * POL, POL, rotH, par(curto(rotuloX(d[cx]), 14), { sz: 9, cor: COR.tinta2 }, { alinhar: "ctr", antes: 0 }), { auto: false, ins: 0 }); });
  } else {
    const grupo = plotW / n, barra = Math.min(0.7 * POL, (grupo * 0.72) / series.length), vao = (grupo - barra * series.length) / 2;
    dados.forEach((d, i) => {
      series.forEach((s, j) => {
        const v = val(d, s), bh = (Math.max(0, v) / max) * plotH, bx = plotX + i * grupo + vao + j * barra;
        sl.retangulo(bx + 6350, plotY + plotH - bh, barra - 12700, bh, SERIES[j]);
        if (n * series.length <= 24) sl.caixa(bx - 0.3 * POL, plotY + plotH - bh - valH, barra + 0.6 * POL, valH, par(fmtNum(v, s.formato ?? f), { sz: 9, cor: COR.tinta2 }, { alinhar: "ctr", antes: 0 }), { auto: false, ins: 0 });
      });
      if (i % passo === 0) sl.caixa(plotX + i * grupo, plotY + plotH + 0.04 * POL, grupo * passo, rotH, par(curto(rotuloX(d[cx]), Math.max(8, Math.round((grupo * passo) / (0.075 * POL)))), { sz: 9, cor: COR.tinta2 }, { alinhar: "ctr", antes: 0 }), { auto: false, ins: 0 });
    });
  }
}

// ---------- montagem ----------
const CORPO_X = M, CORPO_Y = Math.round(1.3 * POL), CORPO_W = W - 2 * M, CORPO_FIM = H - Math.round(0.55 * POL);
const LINHA = 0.27 * POL; // altura de uma linha de texto de 14 pt
const CHARS = 118;         // caracteres por linha na largura toda
const altTexto = (b: Bloco) => b.k === "h3" ? LINHA * 1.25 : LINHA * Math.max(1, Math.ceil(("t" in b ? b.t : "").replace(/\*\*|`/g, "").length / (b.k === "li" ? CHARS - 6 : CHARS))) + 0.06 * POL;
const ALT_LINHA_TAB = Math.round(0.36 * POL);
const ALT_GRAFICO = Math.round(3.5 * POL);

function cabecalho(sl: Slide, titulo: string, rodape: string, n: number) {
  sl.retangulo(0, 0, W, Math.round(0.09 * POL), COR.marca);
  sl.caixa(M, Math.round(0.35 * POL), CORPO_W, Math.round(0.75 * POL), par(titulo, { sz: 26, b: true, cor: COR.marca }, { antes: 0 }), { ancora: "b", auto: false, ins: 0 });
  sl.retangulo(M, Math.round(1.12 * POL), Math.round(0.6 * POL), 28575, COR.destaque);
  sl.caixa(M, H - Math.round(0.45 * POL), CORPO_W - POL, Math.round(0.3 * POL), par(`Vitrine Live · ${curto(rodape, 90)}`, { sz: 9, cor: COR.tinta3 }, { antes: 0 }), { auto: false, ins: 0 });
  sl.caixa(W - M - POL, H - Math.round(0.45 * POL), POL, Math.round(0.3 * POL), par(String(n), { sz: 9, cor: COR.tinta3 }, { alinhar: "r", antes: 0 }), { auto: false, ins: 0 });
}

function textoDe(blocos: Bloco[]) {
  return blocos.map((b) => b.k === "h3" ? par(b.t, { sz: 16, b: true, cor: COR.marca }, { antes: 900 })
    : b.k === "li" ? par(b.t, { sz: b.nivel ? 12 : 14 }, { bullet: b.nivel ? "–" : b.n ? "1" : "•", nivel: b.nivel, antes: b.nivel ? 200 : undefined }) : b.k === "cont" ? par(b.t, { sz: b.nivel ? 11 : 12, cor: COR.tinta }, { recuo: 285750 * (1 + b.nivel), antes: 100 }) : b.k === "p" ? par(b.t, { sz: 14, cor: COR.tinta }) : "").join("");
}

/** Monta o .pptx. Devolve os bytes do arquivo. */
export function gerarPptx(markdown: string, rodape = ""): Uint8Array {
  const { titulo, subtitulo, secoes } = ler(markdown);
  const slides: Slide[] = [];

  // Capa
  const capa = new Slide(COR.marca);
  capa.retangulo(M, Math.round(2.55 * POL), Math.round(0.9 * POL), 38100, COR.destaque);
  capa.caixa(M, Math.round(2.7 * POL), CORPO_W, Math.round(1.6 * POL), par(titulo, { sz: 38, b: true, cor: COR.branco }, { antes: 0 }), { ancora: "t", ins: 0 });
  if (subtitulo) capa.caixa(M, Math.round(4.35 * POL), CORPO_W, Math.round(0.6 * POL), par(subtitulo, { sz: 18, cor: "C9EDE6" }, { antes: 0 }), { ins: 0 });
  capa.caixa(M, H - Math.round(0.9 * POL), CORPO_W, Math.round(0.4 * POL), par("VITRINE LIVE · LIVE COMMERCE", { sz: 12, b: true, cor: COR.destaque }, { antes: 0 }), { ins: 0, auto: false });
  slides.push(capa);

  for (const s of secoes) {
    let sl = new Slide(), y = CORPO_Y, texto: Bloco[] = [], altT = 0, parte = 1;
    const novo = () => { sl = new Slide(); y = CORPO_Y; parte++; cabecalho(sl, `${s.titulo} (cont.)`, rodape || titulo, slides.length + 1); slides.push(sl); };
    const descarregar = () => {
      if (!texto.length) return;
      sl.caixa(CORPO_X, y, CORPO_W, altT, textoDe(texto), { ins: 0 });
      y += altT + 0.12 * POL; texto = []; altT = 0;
    };
    cabecalho(sl, s.titulo, rodape || titulo, slides.length + 1); slides.push(sl);
    for (const b of s.blocos) {
      if (b.k === "tabela") {
        descarregar();
        let resto = b.linhas;
        while (resto.length) {
          let cabe = Math.floor((CORPO_FIM - y) / ALT_LINHA_TAB) - 1;
          if (cabe < Math.min(3, resto.length)) { novo(); cabe = Math.floor((CORPO_FIM - y) / ALT_LINHA_TAB) - 1; }
          const pedaco = resto.slice(0, cabe); resto = resto.slice(cabe);
          sl.tabela(CORPO_X, y, CORPO_W, b.cab, pedaco, ALT_LINHA_TAB);
          y += ALT_LINHA_TAB * (pedaco.length + 1) + 0.2 * POL;
          if (resto.length) novo();
        }
        continue;
      }
      if (b.k === "grafico") {
        descarregar();
        if (y + ALT_GRAFICO > CORPO_FIM) novo();
        desenharGrafico(sl, b.g, CORPO_X, y, CORPO_W, Math.min(ALT_GRAFICO, CORPO_FIM - y));
        y += ALT_GRAFICO + 0.15 * POL;
        continue;
      }
      const a = altTexto(b);
      if (y + altT + a > CORPO_FIM) { descarregar(); if (y + a > CORPO_FIM || y > CORPO_Y) novo(); }
      // título de subseção sozinho no pé do slide vai para o próximo
      texto.push(b); altT += a;
    }
    descarregar();
    void parte;
  }
  return montar(slides, titulo);
}

function montar(slides: Slide[], titulo: string): Uint8Array {
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const vazio = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree>';
  const arquivos: [string, string][] = [
    ["[Content_Types].xml", `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`],
    ["_rels/.rels", `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>`],
    ["docProps/core.xml", `${X}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(titulo)}</dc:title><dc:creator>Vitrine Live</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
    ["docProps/app.xml", `${X}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Vitrine Live</Application><Slides>${slides.length}</Slides></Properties>`],
    ["ppt/presentation.xml", `${X}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`],
    ["ppt/_rels/presentation.xml.rels", `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="${REL}/theme" Target="theme/theme1.xml"/>${slides.map((_, i) => `<Relationship Id="rId${i + 3}" Type="${REL}/slide" Target="slides/slide${i + 1}.xml"/>`).join("")}</Relationships>`],
    ["ppt/slideMasters/slideMaster1.xml", `${X}<p:sldMaster ${NS}><p:cSld>${vazio}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`],
    ["ppt/slideMasters/_rels/slideMaster1.xml.rels", `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${REL}/theme" Target="../theme/theme1.xml"/></Relationships>`],
    ["ppt/slideLayouts/slideLayout1.xml", `${X}<p:sldLayout ${NS} preserve="1"><p:cSld name="Em branco">${vazio}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`],
    ["ppt/slideLayouts/_rels/slideLayout1.xml.rels", `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`],
    ["ppt/theme/theme1.xml", TEMA],
    ...slides.flatMap((s, i) => [
      [`ppt/slides/slide${i + 1}.xml`, s.xml()],
      [`ppt/slides/_rels/slide${i + 1}.xml.rels`, `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`],
    ] as [string, string][]),
  ];
  return zipSemCompressao(arquivos.map(([n, t]) => [n, new TextEncoder().encode(t)]));
}

const cor = (n: string, v: string) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`;
const TEMA = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Vitrine Live"><a:themeElements><a:clrScheme name="Vitrine Live"><a:dk1><a:srgbClr val="${COR.tinta}"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>${cor("dk2", COR.marca)}${cor("lt2", COR.fundo)}${cor("accent1", SERIES[0])}${cor("accent2", SERIES[1])}${cor("accent3", SERIES[2])}${cor("accent4", SERIES[3])}${cor("accent5", COR.marca)}${cor("accent6", COR.destaque)}${cor("hlink", "257DE0")}${cor("folHlink", "9B1868")}</a:clrScheme><a:fontScheme name="Vitrine Live"><a:majorFont><a:latin typeface="${FONTE}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${FONTE}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Vitrine Live"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="28575"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
