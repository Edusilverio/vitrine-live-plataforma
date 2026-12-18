// Conferência automática do rascunho, por código (não depende do modelo "lembrar" das regras).
// Os problemas encontrados vão para a revisão como lista concreta; o que sobrar depois aparece ao usuário.

import type { Mensagem } from "@/lib/ia/vertex";

export type Contexto = { fontes: string; usouTabelas: boolean; de: string; ate: string };

/** Texto de todas as fontes da conversa: pedido, anexos em texto e resultados das consultas. */
export function fontesDaConversa(conversa: Mensagem[]): string {
  const out: string[] = [];
  for (const m of conversa) {
    for (const p of m.parts) {
      if ("text" in p && m.role === "user") out.push(p.text);
      else if ("functionResponse" in p) out.push(JSON.stringify(p.functionResponse.response));
    }
  }
  return out.join("\n");
}

// ---------- números ----------
const MULT: Record<string, number> = { mil: 1e3, k: 1e3, mi: 1e6, m: 1e6, milhão: 1e6, milhões: 1e6, bi: 1e9 };

/** Lê números no padrão brasileiro (1.098.791; 19.883,80; 0,47%; 310,9 mil; +30k). */
function numerosBR(texto: string): { bruto: string; valor: number; decimais: number; pct: boolean }[] {
  const limpo = texto
    .replace(/```[\s\S]*?```/g, " ")                        // blocos de gráfico (JSON)
    .replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, " ")       // datas
    .replace(/\b\d{1,2}h\d{0,2}(min)?\b/gi, " ")              // horários e durações (18h, 3h51)
    .replace(/\b\d{1,2}º?\s+de\s+(janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/gi, " ") // datas por extenso
    .replace(/\b(19|20)\d{2}\b/g, " ")                         // anos
    .replace(/^\s*\d+[.)]\s/gm, " ")                           // numeração de lista
    .replace(/^#+.*$/gm, " ");                                 // títulos
  const re = /(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)\s*(%|mil\b|k\b|mi\b|M\b|milh(?:ão|ões)\b|bi\b)?/g;
  const out: { bruto: string; valor: number; decimais: number; pct: boolean }[] = [];
  for (const m of limpo.matchAll(re)) {
    const [inteiro, dec = ""] = m[1].replace(/\./g, "").split(",");
    let valor = Number(`${inteiro}.${dec || 0}`);
    const suf = (m[2] ?? "").toLowerCase();
    if (MULT[suf]) valor *= MULT[suf];
    if (!dec && !suf && (valor < 10 || valor === 100 || valor === 1000)) continue; // contagens pequenas e bases de fórmula
    out.push({ bruto: m[0].trim(), valor, decimais: dec.length, pct: suf === "%" });
  }
  return out;
}

/** Números das fontes: padrão brasileiro (texto) e padrão do JSON das consultas (ponto decimal). */
function numerosDasFontes(fontes: string): number[] {
  const vs = numerosBR(fontes).map((n) => n.valor);
  for (const m of fontes.matchAll(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)) vs.push(Number(m[0]));
  return vs.filter(Number.isFinite);
}

function bate(n: { valor: number; decimais: number; pct: boolean }, fontes: number[]): boolean {
  const tol = Math.max(0.5 * 10 ** -n.decimais, Math.abs(n.valor) * 0.005);
  return fontes.some((v) => Math.abs(v - n.valor) <= tol || (n.pct && Math.abs(v * 100 - n.valor) <= tol) || Math.abs(Math.round(v) - n.valor) <= tol);
}

// ---------- regras de texto ----------
const JARGAO = /\b(war room|telemetria|governança|SLA|start\s*\/\s*stop|stop\s*\/\s*continue|framework|stakeholders?)\b/gi;
const ABSOLUTO = /\b(comprovad[ao]s?|comprova|garanti(u|ram|do|da)|certamente|sem dúvida|inquestionável|indiscutível)\b/gi;
const INTERNO = /(novas contratações|dúvidas da equipe|nossa equipe comercial|upsell|vender mais projetos|BigQuery|TikTok Shop)/gi;
const MULTIPLICADOR = /\b(\d+(,\d+)?\s*x|(duas|três|quatro|cinco|dez|cem|\d+(,\d+)?)\s+vezes)\s+(mais|maior|superior)/gi;
const CAUSA = /\b(explica|explicam|causou|causaram|foi causad[ao]|é a causa|resultou em|levou a|gerou tração|coincidiu com|graças a|não contou com|não houve|não teve|sem mecânica|direcionamento verbal)\b/i;
const HIPOTESE = /(hipótese|provável|provavelmente|pode ter|podem ter|possível|sugere|a validar|a confirmar)/i;
/** Linha que cita um anexo (imagem, PDF, lâmina): o número vem dali e o código não lê imagem. */
const CITA_ANEXO = /\((?:[^)]*\b)?(anexo|lâmina|imagem|print|pdf|e-?mail)\b[^)]*\)/i;

function secoes(texto: string) {
  const partes = texto.split(/^##\s+/m);
  return partes.slice(1).map((p) => ({ titulo: p.split("\n")[0].trim(), corpo: p }));
}

/** Lista de problemas do rascunho, em frases curtas que a revisão consegue corrigir. */
export function conferirRelatorio(texto: string, c: Contexto): string[] {
  const p: string[] = [];
  const ss = secoes(texto);
  const corpo = ss.filter((s) => !/uso interno/i.test(s.titulo));
  if (corpo.length > 8) p.push(`O relatório tem ${corpo.length} seções "##" (sem contar "Para uso interno"); o limite é 8. Junte ou corte.`);
  if (texto.length > 14_000) p.push(`O relatório tem ${Math.round(texto.length / 1000)} mil caracteres; o alvo é ~12 mil. Corte números e repetições, mantenha as conclusões.`);
  if (/[─-▟]|\$\$|\\text\{/.test(texto)) p.push("Há desenho com caracteres ou LaTeX: troque por tabela ou lista.");

  const achar = (re: RegExp, alvo = texto) => [...new Set([...alvo.matchAll(re)].map((m) => m[0].toLowerCase()))];
  const corpoSo = corpo.map((s) => s.corpo).join("\n");
  const j = achar(JARGAO, corpoSo); if (j.length) p.push(`Jargão interno: ${j.join(", ")}. Use palavras simples.`);
  const a = achar(ABSOLUTO, corpoSo); if (a.length) p.push(`Afirmações absolutas: ${a.join(", ")}. Dados de uma ação não "comprovam" nem "garantem": reescreva com a medida do que se sabe.`);
  const corpoTexto = corpo.map((s) => s.corpo).join("\n");
  const i = achar(INTERNO, corpoTexto); if (i.length) p.push(`Conversa interna da agência no corpo do relatório (${i.join(", ")}): mova para "## Para uso interno" ou retire.`);
  const x = achar(MULTIPLICADOR); if (x.length) p.push(`Multiplicadores contra referência (${x.join(", ")}): confira se as duas pontas têm a mesma definição (total × incremental); se não, retire, e não escreva a comparação nem para negá-la.`);
  const causas = texto.split(/\n|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ*])/).filter((l) => CAUSA.test(l) && !HIPOTESE.test(l));
  if (causas.length) p.push(`Causa ou ausência afirmada como fato (os dados mostram o que aconteceu, não por quê; o que faltou na ação só com fonte): reescreva como hipótese ("provável", "a validar") ou retire:\n${causas.slice(0, 5).map((l) => `   · ${l.trim().slice(0, 160)}`).join("\n")}`);

  // Linhas que dizem "comparável" (sem "não"/"parcialmente"): a revisão confere uma a uma.
  // Em tabela de comparação (cabeçalho com "compar"), linha sem veredito "não comparável" conta como comparável.
  const linhasTab: string[] = [];
  let emComp = false;
  for (const l of texto.split("\n")) {
    if (!/^\s*\|/.test(l)) { emComp = false; continue; }
    if (/\bcompar(a|á)(vel|bilidade|ção|tivo)/i.test(l) && !emComp && !/^\s*\|\s*\*\*/.test(l)) { emComp = true; continue; }
    if (emComp && !/^\s*\|?\s*:?-{2,}/.test(l) && !/não compar|incompar|compar[áa]vel com ressalva|parcialmente/i.test(l)) linhasTab.push(l);
  }
  const comp = [...new Set([...linhasTab, ...texto.split("\n").filter((l) => /\bcompar[áa]vel\b/i.test(l) && !/(não|parcialmente|in)compar|não compar|compar[áa]vel com ressalva/i.test(l))])];
  if (comp.length) p.push(`Confira cada linha marcada "comparável" (mesma definição e mesma base dos dois lados?):\n${comp.slice(0, 8).map((l) => `   · ${l.trim().slice(0, 160)}`).join("\n")}`);

  // Metas sem âncora.
  // "meta" minúsculo é alvo; "Meta" maiúsculo é a empresa, exceto em rótulo ("Meta:", "Metas propostas").
  const metas = texto.split("\n").filter((l) => (/\bmetas?\b/.test(l) || /(^|[|*:]\s*)Metas?(\s*:|\s+(propost|sugerid|para))/.test(l)) && /\d/.test(l) && !/(atual|hoje|referência|benchmark|base|média|mediana|registrad|alcançad)/i.test(l));
  if (metas.length) p.push(`Metas sem âncora (de onde vem o alvo?):\n${metas.slice(0, 5).map((l) => `   · ${l.trim().slice(0, 160)}`).join("\n")}`);

  // Período do painel citado sem uso de tabelas.
  const br = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");
  if (!c.usouTabelas && c.de && (texto.includes(br(c.de)) || /per[ií]odo de (apura|an[aá]lise)/i.test(texto)) && c.de !== c.ate) {
    p.push(`O relatório cita o período do painel (${br(c.de)} a ${br(c.ate)}), mas não usou o BigQuery: use só a data da ação.`);
  }

  // Números sem fonte em texto.
  const fontes = numerosDasFontes(c.fontes);
  const semAnexo = texto.split("\n").filter((l) => !CITA_ANEXO.test(l)).join("\n");
  const sem = [...new Map(numerosBR(semAnexo).filter((n) => !bate(n, fontes)).map((n) => [n.bruto, n])).values()];
  if (sem.length) {
    p.push(`Números que não aparecem em nenhuma fonte em texto nem em resultado de consulta: ${sem.slice(0, 20).map((n) => n.bruto).join("; ")}${sem.length > 20 ? ` (e mais ${sem.length - 20})` : ""}. ` +
      `Se vieram de uma imagem ou PDF anexado, mantenha e cite o anexo; se são contas, confira com consultar_bigquery (SELECT de expressão); se não têm fonte, retire.`);
  }
  return p;
}
