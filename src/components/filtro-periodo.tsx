"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { PRESETS } from "@/lib/periodo";
import { IconeCalendario } from "./icones";

export function FiltroPeriodo({ de, ate, preset }: { de: string; ate: string; preset: string | null }) {
  const router = useRouter();
  const caminho = usePathname();
  const sp = useSearchParams();
  const [pendente, iniciar] = useTransition();
  const [aberto, setAberto] = useState(preset === null);
  const [ini, setIni] = useState(de);
  const [fim, setFim] = useState(ate);

  function ir(mudar: (q: URLSearchParams) => void) {
    const q = new URLSearchParams(sp.toString());
    q.delete("p"); q.delete("de"); q.delete("ate");
    mudar(q);
    iniciar(() => router.push(`${caminho}?${q.toString()}`, { scroll: false }));
  }

  return (
    <div className="nao-imprimir flex flex-wrap items-center gap-2" aria-busy={pendente}>
      <div role="group" aria-label="Período" className="flex flex-wrap rounded-xl border border-borda bg-superficie p-1">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => { setAberto(false); ir((q) => q.set("p", p.id)); }}
            aria-pressed={preset === p.id}
            className={
              "rounded-lg px-3 py-1.5 text-sm transition " +
              (preset === p.id ? "bg-marca font-medium text-white dark:bg-online dark:text-marca" : "text-tinta-2 hover:bg-fundo hover:text-tinta")
            }
          >
            {p.rotulo}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          aria-pressed={preset === null}
          className={
            "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition " +
            (preset === null ? "bg-marca font-medium text-white dark:bg-online dark:text-marca" : "text-tinta-2 hover:bg-fundo hover:text-tinta")
          }
        >
          <IconeCalendario className="size-4" /> Personalizado
        </button>
      </div>
      {aberto && (
        <form
          className="flex items-center gap-2 rounded-xl border border-borda bg-superficie p-1 pl-3"
          onSubmit={(e) => { e.preventDefault(); if (ini && fim && ini <= fim) ir((q) => { q.set("de", ini); q.set("ate", fim); }); }}
        >
          <label className="sr-only" htmlFor="per-de">De</label>
          <input id="per-de" type="date" value={ini} max={fim} onChange={(e) => setIni(e.target.value)} className="num rounded-md text-sm text-tinta outline-none" />
          <span className="text-tinta-3">até</span>
          <label className="sr-only" htmlFor="per-ate">Até</label>
          <input id="per-ate" type="date" value={fim} min={ini} onChange={(e) => setFim(e.target.value)} className="num rounded-md text-sm text-tinta outline-none" />
          <button type="submit" className="rounded-lg bg-livestream px-3 py-1.5 text-sm font-semibold text-marca hover:bg-livestream-600">Aplicar</button>
        </form>
      )}
      {pendente && <span className="text-sm text-tinta-3">Atualizando...</span>}
    </div>
  );
}
