"use client";

import { Fragment, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { brlCompacto, compacto, fmt } from "@/lib/formato";

// Markdown simples do relatório (títulos, parágrafos, listas, tabelas, negrito/itálico/código) e blocos ```grafico.
// Nada de HTML cru: tudo vira elemento React (o texto do modelo nunca entra como HTML).

const SERIES = ["var(--color-serie-1)", "var(--color-serie-2)", "var(--color-serie-3)", "var(--color-serie-4)"];

function inline(s: string, k = 0): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_|`([^`]+)`)/g;
  let i = 0, m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > i) out.push(s.slice(i, m.index));
    if (m[2]) out.push(<strong key={k++} className="font-semibold text-tinta">{m[2]}</strong>);
    else if (m[3] || m[4]) out.push(<em key={k++}>{m[3] || m[4]}</em>);
    else if (m[5]) out.push(<code key={k++} className="rounded bg-fundo px-1 text-[0.9em]">{m[5]}</code>);
    i = m.index + m[0].length;
  }
  if (i < s.length) out.push(s.slice(i));
  return out;
}

type Serie = { chave: string; rotulo?: string; formato?: string };
type Grafico = { tipo?: string; titulo?: string; x?: string; series?: Serie[]; dados?: Record<string, unknown>[] };
const formato = (f?: string) => (f === "brl" ? "brl2" : f === "pct" ? "pct" : "int") as "brl2" | "pct" | "int";
const eixo = (f?: string) => (v: number) => (f === "brl" ? brlCompacto(v) : f === "pct" ? fmt(v, "pct") : compacto(v));
const rotuloX = (v: unknown) => { const s = String(v ?? ""); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8)}/${s.slice(5, 7)}` : s.length > 24 ? s.slice(0, 23) + "…" : s; };

function BlocoGrafico({ json, largura }: { json: string; largura?: number }) {
  let g: Grafico;
  try { g = JSON.parse(json); } catch { return <p className="text-xs text-tinta-3">(gráfico inválido)</p>; }
  const series = (g.series ?? []).slice(0, 4), x = g.x ?? "x";
  const dados = (g.dados ?? []).slice(0, 40).map((d) => ({ ...d, ...Object.fromEntries(series.map((s) => [s.chave, d[s.chave] == null ? null : Number(d[s.chave])])) }));
  if (!series.length || !dados.length) return null;
  const f = series[0].formato;
  const linhas = g.tipo === "linhas";
  const comum = { data: dados, margin: { top: 8, right: 8, bottom: 0, left: 4 } };
  const dica = (
    <Tooltip cursor={linhas ? { stroke: "var(--color-eixo)" } : { fill: "var(--color-online)", fillOpacity: 0.08 }}
      content={({ active, payload, label }) => !active || !payload?.length ? null : (
        <div className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm shadow-lg">
          <div className="text-xs text-tinta-2">{String(label)}</div>
          {payload.map((p, i) => {
            const s = series.find((z) => z.chave === p.dataKey);
            return <div key={i} className="num flex items-center gap-1.5 text-tinta"><span className="size-2 rounded-full" style={{ background: SERIES[series.indexOf(s!)] }} />{s?.rotulo ?? s?.chave}: <b>{fmt(Number(p.value), formato(s?.formato))}</b></div>;
          })}
        </div>
      )} />
  );
  const eixos = (
    <>
      <CartesianGrid vertical={false} stroke="var(--color-grade)" />
      <XAxis dataKey={x} tickFormatter={rotuloX} interval="preserveStartEnd" minTickGap={10} tickLine={false} axisLine={{ stroke: "var(--color-eixo)" }} tick={{ fill: "var(--color-tinta-2)", fontSize: 11 }} />
      <YAxis tickFormatter={eixo(f)} tickLine={false} axisLine={false} width={70} tick={{ fill: "var(--color-tinta-2)", fontSize: 11 }} />
    </>
  );
  return (
    <figure className="md-grafico my-4 rounded-xl border border-borda bg-superficie p-3">
      {g.titulo && <figcaption className="mb-2 text-sm font-medium text-tinta">{g.titulo}</figcaption>}
      {series.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-3 text-xs text-tinta-2">
          {series.map((s, i) => <span key={s.chave} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SERIES[i] }} />{s.rotulo ?? s.chave}</span>)}
        </div>
      )}
      <div className="h-60" role="img" aria-label={g.titulo ?? "Gráfico"} style={largura ? { width: largura, maxWidth: "100%" } : undefined}>
        <ResponsiveContainer width={largura ?? "100%"} height="100%">
          {linhas ? (
            <LineChart {...comum}>{eixos}{dica}
              {series.map((s, i) => <Line key={s.chave} dataKey={s.chave} stroke={SERIES[i]} strokeWidth={2} dot={dados.length <= 12 ? { r: 3, strokeWidth: 0, fill: SERIES[i] } : false} activeDot={{ r: 4 }} connectNulls />)}
            </LineChart>
          ) : (
            <BarChart {...comum} barCategoryGap="18%" barGap={2}>{eixos}{dica}
              {series.map((s, i) => <Bar key={s.chave} dataKey={s.chave} fill={SERIES[i]} radius={[4, 4, 0, 0]} maxBarSize={28} />)}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

function Tabela({ linhas }: { linhas: string[] }) {
  const cel = (l: string) => l.trim().replace(/^\||(?<!\\)\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
  const cab = cel(linhas[0]);
  const ajustar = (r: string[]) => (r.length > cab.length ? [...r.slice(0, cab.length - 1), r.slice(cab.length - 1).filter(Boolean).join(" · ")] : r);
  const corpo = linhas.slice(2).map((l) => ajustar(cel(l)));
  const numerica = cab.map((_, j) => corpo.length > 0 && corpo.every((r) => /^[-–+]?\s*(R\$\s*)?[\d.,]+\s*(%|mil|mi|h|min)?$|^[-–—]$/.test(r[j] ?? "")));
  return (
    <div className="md-tabela my-3 overflow-x-auto rounded-lg border border-borda">
      <table className="w-full text-sm">
        <thead className="bg-fundo text-xs text-tinta-2"><tr>{cab.map((c, j) => <th key={j} className={"px-2.5 py-1.5 font-medium " + (numerica[j] ? "text-right" : "text-left")}>{inline(c)}</th>)}</tr></thead>
        <tbody>{corpo.map((r, i) => <tr key={i} className="border-t border-borda">{cab.map((_, j) => <td key={j} className={"px-2.5 py-1.5 " + (numerica[j] ? "num text-right" : "")}>{inline(r[j] ?? "")}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** largura: gráficos com largura fixa em px (página de impressão, para caber no A4). */
export function Markdown({ texto, largura }: { texto: string; largura?: number }) {
  const ls = texto.replace(/\r/g, "").split("\n");
  const out: ReactNode[] = [];
  let i = 0, k = 0;
  while (i < ls.length) {
    const l = ls[i];
    const cerca = l.match(/^```\s*(\w*)/);
    if (cerca) {
      const corpo: string[] = [];
      i++;
      while (i < ls.length && !ls[i].startsWith("```")) corpo.push(ls[i++]);
      i++;
      out.push(cerca[1] === "grafico" ? <BlocoGrafico key={k++} json={corpo.join("\n")} largura={largura} /> : <pre key={k++} className="my-3 overflow-x-auto rounded-lg bg-fundo p-3 text-xs">{corpo.join("\n")}</pre>);
      continue;
    }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) {
      const n = h[1].length;
      const cls = n === 1 ? "md-h1 mt-1 mb-2 text-xl font-semibold text-tinta" : n === 2 ? "md-h2 mt-6 mb-2 text-base font-semibold text-tinta" : "md-h3 mt-4 mb-1 text-sm font-semibold text-tinta";
      out.push(n === 1 ? <h2 key={k++} className={cls}>{inline(h[2])}</h2> : <h3 key={k++} className={cls}>{inline(h[2])}</h3>);
      i++; continue;
    }
    if (/^\s*\|/.test(l) && i + 1 < ls.length && /^\s*\|?\s*:?-{2,}/.test(ls[i + 1])) {
      const t: string[] = [];
      while (i < ls.length && /^\s*\|/.test(ls[i])) t.push(ls[i++]);
      out.push(<Tabela key={k++} linhas={t} />);
      continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) {
      // Lista com sublistas (recuo de 2 espaços por nível): marcador próprio, numeração por nível.
      // Linha recuada logo abaixo de um item (ex.: "fórmula: ...", "*Responsável:* ...") continua o item.
      const itens: { t: string[]; nivel: number; marca: string }[] = [];
      const conta = [0, 0, 0];
      const ehItem = (s: string) => /^\s*([-*•]|\d+[.)])\s+/.test(s);
      const ehContinuacao = (s: string) => /^\s+\S/.test(s) && !ehItem(s) && !/^\s*(\||```|#)/.test(s);
      while (i < ls.length && (ehItem(ls[i]) || (itens.length && ehContinuacao(ls[i])))) {
        if (!ehItem(ls[i])) { itens[itens.length - 1].t.push(ls[i++].trim()); continue; }
        const m = ls[i++].match(/^(\s*)([-*•]|\d+[.)])\s+(.*)/)!;
        const nivel = Math.min(2, Math.floor(m[1].replace(/\t/g, "  ").length / 2));
        conta[nivel]++; for (let n = nivel + 1; n < 3; n++) conta[n] = 0;
        itens.push({ t: [m[3].trimEnd()], nivel, marca: /\d/.test(m[2]) ? `${parseInt(m[2], 10) || conta[nivel]}.` : nivel ? "–" : "•" });
      }
      out.push(
        <div key={k++} className="md-lista my-2 space-y-1">
          {itens.map((it, j) => (
            <div key={j} className={"md-item flex gap-2 " + (it.nivel ? "text-[0.95em]" : "")} style={{ paddingLeft: `${it.nivel * 1.25}rem` }}>
              {it.marca === "•"
                ? <span className="md-marca flex h-[1.5em] w-3 shrink-0 items-center justify-center"><span className="size-[0.4em] rounded-full bg-online" /></span>
                : <span className={"md-marca shrink-0 text-online " + (it.marca.length > 1 ? "num min-w-[1.4em] text-right font-medium" : "w-3 text-center")}>{it.marca}</span>}
              <span className="min-w-0">{it.t.map((p, n) => <Fragment key={n}>{n > 0 && <br />}{n > 0 ? <span className="text-tinta-3 text-[0.95em]">{inline(p)}</span> : inline(p)}</Fragment>)}</span>
            </div>
          ))}
        </div>,
      );
      continue;
    }
    if (/^\s*(---|\*\*\*)\s*$/.test(l)) { out.push(<hr key={k++} className="my-4 border-borda" />); i++; continue; }
    if (!l.trim()) { i++; continue; }
    const par: string[] = [];
    while (i < ls.length && ls[i].trim() && !/^(#{1,4}\s|```|\s*\||\s*([-*•]|\d+[.)])\s+)/.test(ls[i])) par.push(ls[i++]);
    if (!par.length) par.push(ls[i++]); // linha que parecia tabela mas não é
    out.push(<p key={k++} className="my-2 leading-relaxed">{par.map((p, j) => <Fragment key={j}>{j > 0 && <br />}{inline(p)}</Fragment>)}</p>);
  }
  return <div className="md text-sm text-tinta-2">{out}</div>;
}
