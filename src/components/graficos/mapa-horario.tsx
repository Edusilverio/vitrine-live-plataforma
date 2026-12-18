"use client";

import { useMemo, useState } from "react";
import { useExportar } from "../dados-exportaveis";
import { fmt } from "@/lib/formato";

export type Celula = { dia_semana: number; hora: number; lives: number; gmv: number; horas: number };

// Rampa sequencial em um só tom (Índigo), do claro ao escuro.
// Cores no globals.css (--color-rampa-*), invertidas no tema escuro.
const RAMPA = [0, 1, 2, 3, 4].map((i) => `var(--color-rampa-${i})`);
const DIAS = [
  { n: 2, r: "Seg" }, { n: 3, r: "Ter" }, { n: 4, r: "Qua" }, { n: 5, r: "Qui" }, { n: 6, r: "Sex" }, { n: 7, r: "Sáb" }, { n: 1, r: "Dom" },
];
const DIA_LONGO: Record<number, string> = { 1: "domingo", 2: "segunda", 3: "terça", 4: "quarta", 5: "quinta", 6: "sexta", 7: "sábado" };

type Medida = "gmv_hora" | "lives";

export function MapaHorario({ celulas }: { celulas: Celula[] }) {
  const [medida, setMedida] = useState<Medida>("gmv_hora");
  const [foco, setFoco] = useState<Celula | null>(null);
  const attrExportar = useExportar(useMemo(() => ({
    titulo: "Horários",
    colunas: [
      { chave: "dia", rotulo: "Dia da semana", formato: "texto" as const }, { chave: "hora", rotulo: "Hora de início", formato: "int" as const },
      { chave: "lives", rotulo: "Lives", formato: "int" as const }, { chave: "gmv", rotulo: "GMV", formato: "brl" as const },
      { chave: "horas", rotulo: "Horas", formato: "horas" as const }, { chave: "gmv_hora", rotulo: "GMV por hora", formato: "brl" as const },
    ],
    linhas: [...celulas].sort((a, b) => ((a.dia_semana + 5) % 7) - ((b.dia_semana + 5) % 7) || a.hora - b.hora)
      .map((c) => ({ ...c, dia: DIA_LONGO[c.dia_semana], gmv_hora: c.horas > 0 ? c.gmv / c.horas : null })),
  }), [celulas]));

  if (!celulas.length) return <p className="py-10 text-center text-sm text-tinta-3">Sem lives no período.</p>;

  const horas = celulas.map((c) => c.hora);
  const hMin = Math.min(...horas), hMax = Math.max(...horas);
  const faixa = Array.from({ length: hMax - hMin + 1 }, (_, i) => hMin + i);
  const mapa = new Map(celulas.map((c) => [`${c.dia_semana}-${c.hora}`, c]));
  const valor = (c: Celula) => (medida === "lives" ? c.lives : c.horas > 0 ? c.gmv / c.horas : 0);

  // Faixas por quantis dos valores positivos: separa bem mesmo com outliers.
  const vals = celulas.map(valor).filter((v) => v > 0).sort((a, b) => a - b);
  const cortes = [0.2, 0.4, 0.6, 0.8].map((q) => vals[Math.min(vals.length - 1, Math.floor(q * vals.length))] ?? 0);
  const faixaDe = (v: number) => (v <= 0 ? -1 : cortes.filter((c) => v > c).length);
  const fmtV = (v: number) => (medida === "lives" ? fmt(v, "int") : fmt(v, "brl"));

  return (
    <div {...attrExportar}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-lg border border-borda p-0.5 text-xs">
          {([["gmv_hora", "GMV por hora"], ["lives", "Nº de lives"]] as const).map(([k, r]) => (
            <button key={k} type="button" onClick={() => setMedida(k)} aria-pressed={medida === k}
              className={"rounded-md px-2.5 py-1 " + (medida === k ? "bg-fundo font-medium text-online" : "text-tinta-2")}>{r}</button>
          ))}
        </div>
        <div className="min-h-5 text-xs text-tinta-2" aria-live="polite">
          {foco ? (
            <span className="num">
              <b className="text-tinta">{DIA_LONGO[foco.dia_semana]}, {String(foco.hora).padStart(2, "0")}h</b> · {foco.lives} {foco.lives === 1 ? "live" : "lives"} · {fmt(foco.gmv, "brl")} · {fmt(foco.horas > 0 ? foco.gmv / foco.horas : 0, "brl")}/h
            </span>
          ) : (
            "Passe o mouse sobre um horário"
          )}
        </div>
      </div>
      <div className="rolagem">
        <table className="border-separate border-spacing-[3px]" onMouseLeave={() => setFoco(null)}>
          <thead>
            <tr>
              <th />
              {faixa.map((h) => (
                <th key={h} scope="col" className="num w-8 text-center text-[11px] font-normal text-tinta-3">{String(h).padStart(2, "0")}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DIAS.map((d) => (
              <tr key={d.n}>
                <th scope="row" className="pr-2 text-left text-xs font-normal text-tinta-2">{d.r}</th>
                {faixa.map((h) => {
                  const c = mapa.get(`${d.n}-${h}`);
                  const f = c ? faixaDe(valor(c)) : -2;
                  const fundo = f >= 0 ? RAMPA[f] : f === -1 ? "var(--color-vazio)" : "transparent";
                  return (
                    <td key={h} className="p-0">
                      <button
                        type="button"
                        disabled={!c}
                        onMouseEnter={() => c && setFoco(c)}
                        onFocus={() => c && setFoco(c)}
                        aria-label={c ? `${DIA_LONGO[d.n]} ${h}h: ${c.lives} lives, ${fmtV(valor(c))}` : `${DIA_LONGO[d.n]} ${h}h: sem lives`}
                        className={"block h-7 w-8 rounded-[5px] transition " + (c ? "cursor-pointer hover:ring-2 hover:ring-online/50" : "border border-dashed border-grade")}
                        style={{ background: fundo }}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-tinta-2">
        <span>{medida === "lives" ? "Lives" : "GMV/hora"}:</span>
        <span className="flex items-center gap-1"><span className="inline-block size-3 rounded-sm bg-vazio" /> sem venda</span>
        {RAMPA.map((cor, i) => (
          <span key={cor} className="num flex items-center gap-1">
            <span className="inline-block size-3 rounded-sm" style={{ background: cor }} />
            {i === 0 ? `até ${fmtV(cortes[0])}` : i === RAMPA.length - 1 ? `> ${fmtV(cortes[3])}` : `${fmtV(cortes[i - 1])}–${fmtV(cortes[i])}`}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-tinta-3">Hora de início da live, horário de Brasília.</p>
    </div>
  );
}
