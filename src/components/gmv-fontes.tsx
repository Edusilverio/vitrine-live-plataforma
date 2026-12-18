"use client";

import { useId, useState } from "react";
import { attrKpi } from "@/lib/exportar";
import { div, fmt, variacao } from "@/lib/formato";

export type Fonte = { id: string; rotulo: string; valor: number; anterior: number; ajuda: string };

/**
 * Botão "Ver por fonte" do card de resultados: abre o GMV separado por origem (lives, vídeos, vitrine).
 * Os números ficam sempre no HTML (o Excel e o PDF levam a abertura mesmo com o painel fechado).
 */
export function GmvFontes({ fontes, total, nota }: { fontes: Fonte[]; total: number; nota?: React.ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  return (
    <div className="mt-5 border-t border-white/15 pt-4">
      <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-controls={id}
        className="nao-imprimir inline-flex items-center gap-2 rounded-lg border border-white/25 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-white/10"
      >
        {aberto ? "Esconder fontes" : "Ver GMV por fonte"}
        <span aria-hidden className={"text-xs transition " + (aberto ? "rotate-180" : "")}>▾</span>
      </button>
      {/* Dica: abre ao passar o mouse ou ao focar (teclado / toque). */}
      <span className="nao-imprimir group relative">
        <button type="button" aria-label="Como os valores são calculados" aria-describedby={id + "-dica"}
          className="grid size-7 cursor-help place-items-center rounded-full border border-white/25 text-xs text-baby/80 transition hover:bg-white/10 focus-visible:bg-white/10">ⓘ</button>
        <span id={id + "-dica"} role="tooltip"
          className="invisible absolute top-full left-0 z-20 mt-2 w-[min(22rem,80vw)] rounded-xl bg-white p-4 text-left text-xs leading-relaxed text-tinta opacity-0 shadow-xl ring-1 ring-black/10 transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 dark:bg-superficie">
          <span className="block font-semibold">Como os valores são calculados</span>
          <span className="mt-1.5 block"><b>GMV total</b> = {fontes.map((f) => f.rotulo.toLowerCase()).join(" + ")}. Vendas atribuídas às contas da agência, pela data da compra.</span>
          {fontes.map((f) => <span key={f.id} className="mt-1.5 block"><b>{f.rotulo}:</b> {f.ajuda}</span>)}
          <span className="mt-1.5 block text-tinta-2">O GMV das lojas não entra na soma: ele inclui vendas feitas fora da agência e já contém as lives e os vídeos.</span>
        </span>
      </span>
      </div>
      <div id={id} className={(aberto ? "" : "hidden ") + "print:block"}>
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {fontes.map((f) => {
            const v = variacao(f.valor, f.anterior || null);
            const parte = div(f.valor, total);
            return (
              <li key={f.id} {...attrKpi({ rotulo: `GMV ${f.rotulo.toLowerCase()}`, valor: f.valor, anterior: f.anterior, formato: "brl" })}
                className="min-w-0 rounded-xl bg-white/[0.07] px-4 py-3" title={f.ajuda}>
                <div className="flex items-baseline justify-between gap-2 text-sm text-baby/85">
                  <span className="flex min-w-0 items-center gap-1.5"><span className="truncate">{f.rotulo}</span><span aria-hidden className="cursor-help text-[11px] text-baby/60">ⓘ</span></span>
                  <span className="num text-xs text-baby/70">{fmt(parte, "pct")}</span>
                </div>
                <div className="num mt-1 text-xl leading-tight font-semibold text-livestream">{fmt(f.valor, "brl")}</div>
                <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-livestream/70" style={{ width: `${Math.max(0, Math.min(1, parte ?? 0)) * 100}%` }} />
                </div>
                <div className="num mt-1.5 text-xs text-baby/70">
                  {v === null ? "sem base de comparação" : `${v > 0 ? "▲ +" : v < 0 ? "▼ " : ""}${fmt(v, "pct")} vs. período anterior`}
                </div>
              </li>
            );
          })}
        </ul>
        {nota && <p className="mt-3 text-xs leading-relaxed text-baby/70">{nota}</p>}
      </div>
    </div>
  );
}
