"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import type { FiltroGrupo as Filtro } from "@/lib/dados/escopo";

/** Filtro de segmento (shoppings × marcas) e de um shopping/marca específico. Vai na URL como ?seg=. */
export function FiltroGrupo({ filtro }: { filtro: Filtro }) {
  const router = useRouter();
  const caminho = usePathname();
  const sp = useSearchParams();
  const [pendente, iniciar] = useTransition();
  if (filtro.opcoes.length <= 1) return null;

  function mudar(v: string) {
    const q = new URLSearchParams(sp.toString());
    if (v) q.set("seg", v); else q.delete("seg");
    iniciar(() => router.push(`${caminho}?${q.toString()}`, { scroll: false }));
  }

  const soltas = filtro.opcoes.filter((o) => !o.secao);
  const secoes = (["Shoppings", "Marcas"] as const).map((s) => ({ s, itens: filtro.opcoes.filter((o) => o.secao === s) })).filter((x) => x.itens.length);
  return (
    <label className="nao-imprimir flex items-center gap-2 text-sm text-tinta-2" aria-busy={pendente}>
      <span className="sr-only sm:not-sr-only">Shopping ou marca</span>
      <select
        data-filtro-grupo
        value={filtro.valor}
        onChange={(e) => mudar(e.target.value)}
        className={"max-w-64 rounded-xl border bg-superficie px-3 py-2 text-sm font-medium text-tinta outline-none focus:border-online " + (filtro.valor ? "border-online" : "border-borda")}
      >
        {soltas.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
        {secoes.map(({ s, itens }) => (
          <optgroup key={s} label={s}>
            {itens.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
