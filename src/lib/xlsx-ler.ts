import { inflateRawSync } from "node:zlib";

// Leitura simples de .xlsx (sem dependência): abre o zip, lê as abas e devolve cada uma como texto
// separado por tabulação. Usado para mandar planilhas anexadas à IA. Fórmulas saem pelo valor calculado.

const LIMITE_ENTRADA = 40 * 1024 * 1024; // descompactado, por arquivo do zip

function arquivosDoZip(zip: Buffer): Map<string, Buffer> {
  // Fim do diretório central: assinatura 0x06054b50 nos últimos 64 KB.
  let fim = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65_557); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) { fim = i; break; }
  }
  if (fim < 0) throw new Error("arquivo .xlsx inválido");
  const total = zip.readUInt16LE(fim + 10);
  let p = zip.readUInt32LE(fim + 16);
  const saida = new Map<string, Buffer>();
  for (let n = 0; n < total; n++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error("arquivo .xlsx inválido");
    const metodo = zip.readUInt16LE(p + 10), tamComp = zip.readUInt32LE(p + 20), tamOrig = zip.readUInt32LE(p + 24);
    const lNome = zip.readUInt16LE(p + 28), lExtra = zip.readUInt16LE(p + 30), lComent = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const nome = zip.subarray(p + 46, p + 46 + lNome).toString("utf8");
    p += 46 + lNome + lExtra + lComent;
    if (!/^(xl\/|\[Content_Types\])/.test(nome) || nome.endsWith("/")) continue;
    if (tamOrig > LIMITE_ENTRADA) throw new Error("planilha grande demais");
    const ini = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const dados = zip.subarray(ini, ini + tamComp);
    if (metodo === 0) saida.set(nome, Buffer.from(dados));
    else if (metodo === 8) saida.set(nome, inflateRawSync(dados, { maxOutputLength: LIMITE_ENTRADA }));
  }
  return saida;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const desescapar = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] ?? m));
const atributo = (tag: string, nome: string) => tag.match(new RegExp(`\\s${nome}="([^"]*)"`))?.[1];
/** Texto de um <si> ou <is>: junta os <t>, ignorando a pronúncia (<rPh>). */
const textoRico = (xml: string) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => desescapar(m[1])).join("");

function coluna(ref: string): number {
  let n = 0;
  for (const c of ref.replace(/\d+$/, "")) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

/** Estilos que são data (formatos internos 14–22 e 45–47, ou formato próprio com d/m/a e sem texto entre aspas). */
function estilosDeData(xml: string | undefined): Set<number> {
  const datas = new Set<number>();
  if (!xml) return datas;
  const proprios = new Map<number, string>();
  for (const m of xml.matchAll(/<numFmt\b[^>]*>/g)) proprios.set(Number(atributo(m[0], "numFmtId")), desescapar(atributo(m[0], "formatCode") ?? ""));
  const xfs = xml.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0] ?? "";
  [...xfs.matchAll(/<xf\b[^>]*>/g)].forEach((m, i) => {
    const id = Number(atributo(m[0], "numFmtId") ?? 0);
    const cod = (proprios.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]/g, "");
    if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dmy]/i.test(cod) && !/[0#]/.test(cod.replace(/[dmyhs]/gi, ""))) datas.add(i);
  });
  return datas;
}

function dataDoExcel(n: number): string {
  const ms = Math.round((n - 25569) * 86_400_000);
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return String(n);
  const iso = d.toISOString();
  return n % 1 === 0 ? iso.slice(0, 10) : iso.slice(0, 16).replace("T", " ");
}

const numero = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) ? String(Math.round(n * 1e10) / 1e10) : s;
};

/** Converte o .xlsx em texto: "## Aba: nome" e as linhas com as células separadas por tabulação. */
export function xlsxParaTexto(xlsx: Buffer, limiteCaracteres = 120_000): string {
  const zip = arquivosDoZip(xlsx);
  const ler = (n: string) => zip.get(n)?.toString("utf8");
  const livro = ler("xl/workbook.xml");
  if (!livro) throw new Error("arquivo .xlsx inválido");
  const rels = new Map<string, string>();
  for (const m of (ler("xl/_rels/workbook.xml.rels") ?? "").matchAll(/<Relationship\b[^>]*>/g)) {
    const alvo = atributo(m[0], "Target") ?? "";
    rels.set(atributo(m[0], "Id") ?? "", alvo.startsWith("/") ? alvo.slice(1) : `xl/${alvo}`);
  }
  const compartilhadas = [...(ler("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textoRico(m[1]));
  const datas = estilosDeData(ler("xl/styles.xml"));

  const partes: string[] = [];
  let tamanho = 0;
  for (const m of livro.matchAll(/<sheet\b[^>]*>/g)) {
    const nome = desescapar(atributo(m[0], "name") ?? "Aba");
    const xml = ler(rels.get(atributo(m[0], "r:id") ?? "") ?? "");
    if (!xml) continue;
    const linhas: string[] = [];
    for (const lm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const celulas: string[] = [];
      for (const cm of lm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const tag = cm[1], corpo = cm[2] ?? "";
        const tipo = atributo(tag, "t"), estilo = Number(atributo(tag, "s") ?? -1);
        const v = desescapar(corpo.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "");
        let valor = "";
        if (tipo === "s") valor = compartilhadas[Number(v)] ?? "";
        else if (tipo === "inlineStr") valor = textoRico(corpo);
        else if (tipo === "b") valor = v === "1" ? "VERDADEIRO" : v === "0" ? "FALSO" : "";
        else if (tipo === "str" || tipo === "e") valor = v;
        else if (v !== "") valor = datas.has(estilo) ? dataDoExcel(Number(v)) : numero(v);
        const ref = atributo(tag, "r");
        const col = ref ? coluna(ref) : celulas.length;
        while (celulas.length < col) celulas.push("");
        celulas[col] = valor.replace(/[\t\r\n]+/g, " ").trim();
      }
      while (celulas.length && !celulas[celulas.length - 1]) celulas.pop();
      if (celulas.length) linhas.push(celulas.join("\t"));
    }
    const bloco = `## Aba: ${nome} (${linhas.length} linhas)\n${linhas.join("\n")}`;
    partes.push(bloco);
    tamanho += bloco.length;
    if (tamanho > limiteCaracteres) break;
  }
  const texto = partes.join("\n\n");
  return texto.length > limiteCaracteres ? `${texto.slice(0, limiteCaracteres)}\n[... planilha cortada: passou de ${limiteCaracteres} caracteres]` : texto;
}
