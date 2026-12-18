// Gerador mínimo de .xlsx (Office Open XML), sem dependências: zip sem compressão + XML das planilhas.
// Roda no navegador e no servidor. Números ficam como número (com formato), textos como texto.

import type { Formato } from "./formato";

export type Celula = string | number | null | undefined | { v: number | null; f: Formato | "data" };
export type Planilha = { nome: string; linhas: Celula[][]; larguras?: number[] };

// Formatos de número do Excel por formato da plataforma (ids 164+ são personalizados).
const NUM_FMT: Record<string, { id: number; codigo: string }> = {
  brl: { id: 164, codigo: '"R$" #,##0' },
  brl2: { id: 165, codigo: '"R$" #,##0.00' },
  int: { id: 3, codigo: "" },
  compacto: { id: 3, codigo: "" },
  pct: { id: 166, codigo: "0.0%" },
  pct2: { id: 10, codigo: "" },
  horas: { id: 167, codigo: '0.0" h"' },
  dec1: { id: 168, codigo: "0.0" },
  seg: { id: 169, codigo: '0" s"' },
  data: { id: 14, codigo: "" },
};
// Índice do estilo (cellXfs) por formato: 0 = padrão, 1 = cabeçalho em negrito, depois um por formato.
const FORMATOS = Object.keys(NUM_FMT);
const estilo = (f: string) => 2 + FORMATOS.indexOf(f);

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

function coluna(i: number) {
  let s = "";
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

function xmlCelula(c: Celula, ref: string, cabecalho: boolean): string {
  if (c === null || c === undefined || c === "") return "";
  if (typeof c === "object") {
    if (c.v === null || !Number.isFinite(c.v)) return "";
    if (c.f === "data") {
      // Data em texto AAAA-MM-DD vira número de série do Excel.
      return `<c r="${ref}" s="${estilo("data")}"><v>${c.v}</v></c>`;
    }
    return `<c r="${ref}" s="${estilo(c.f)}"><v>${c.v}</v></c>`;
  }
  if (typeof c === "number") return Number.isFinite(c) ? `<c r="${ref}"><v>${c}</v></c>` : "";
  return `<c r="${ref}" t="inlineStr"${cabecalho ? ' s="1"' : ""}><is><t xml:space="preserve">${esc(c)}</t></is></c>`;
}

/** Número de série do Excel para uma data AAAA-MM-DD. */
export function serialData(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86_400_000 + 25_569;
}

function xmlPlanilha(p: Planilha, linhaCabecalho: number): string {
  const cols = p.larguras?.length
    ? `<cols>${p.larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const linhas = p.linhas
    .map((l, r) => `<row r="${r + 1}">${l.map((c, i) => xmlCelula(c, coluna(i) + (r + 1), r === linhaCabecalho)).join("")}</row>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${linhas}</sheetData></worksheet>`;
}

const ESTILOS = () => {
  const personalizados = Object.values(NUM_FMT).filter((n) => n.codigo);
  const numFmts = `<numFmts count="${personalizados.length}">${personalizados.map((n) => `<numFmt numFmtId="${n.id}" formatCode="${esc(n.codigo)}"/>`).join("")}</numFmts>`;
  const xfs = [`<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>`, `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1"/>`]
    .concat(FORMATOS.map((f) => `<xf numFmtId="${NUM_FMT[f].id}" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/>`));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${numFmts}<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs></styleSheet>`;
};

/** Nome de aba válido no Excel (até 31 caracteres, sem []:*?/\ e único). */
function nomesAbas(nomes: string[]) {
  const usados = new Set<string>();
  return nomes.map((n) => {
    let base = (n.replace(/[[\]:*?/\\]/g, " ").trim() || "Dados").slice(0, 28);
    let nome = base, i = 2;
    while (usados.has(nome.toLowerCase())) nome = `${base.slice(0, 26)} ${i++}`;
    usados.add(nome.toLowerCase());
    return nome;
  });
}

/** Monta o .xlsx. Em cada planilha, a linha `cabecalho` (padrão: 0) sai em negrito. */
export function gerarXlsx(planilhas: Planilha[], cabecalhos: number[] = []): Uint8Array {
  const nomes = nomesAbas(planilhas.map((p) => p.nome));
  const arquivos: [string, string][] = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${planilhas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomes.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${planilhas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${planilhas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", ESTILOS()],
    ...planilhas.map((p, i) => [`xl/worksheets/sheet${i + 1}.xml`, xmlPlanilha(p, cabecalhos[i] ?? 0)] as [string, string]),
  ];
  return zipSemCompressao(arquivos.map(([n, t]) => [n, new TextEncoder().encode(t)]));
}

// ── zip (método "store") ──
const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(d: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = TABELA_CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zipSemCompressao(arquivos: [string, Uint8Array][]): Uint8Array {
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [nome, dados] of arquivos) {
    const n = new TextEncoder().encode(nome);
    const crc = crc32(dados);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true); local.setUint32(14, crc, true);
    local.setUint32(18, dados.length, true); local.setUint32(22, dados.length, true); local.setUint16(26, n.length, true);
    partes.push(new Uint8Array(local.buffer), n, dados);

    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, dados.length, true); c.setUint32(24, dados.length, true);
    c.setUint16(28, n.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), n);
    offset += 30 + n.length + dados.length;
  }
  const tamCentral = central.reduce((s, p) => s + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamCentral, true); fim.setUint32(16, offset, true);
  const todas = [...partes, ...central, new Uint8Array(fim.buffer)];
  const out = new Uint8Array(todas.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of todas) { out.set(p, o); o += p.length; }
  return out;
}
