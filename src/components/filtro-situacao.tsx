"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { SITUACOES, type Situacao } from "@/lib/situacao";

/** Filtro da carteira de contas (?contas=): todas, só as que fizeram live no período ou só as paradas. */
export function FiltroSituacao({ valor, contagem }: { valor: Situacao; contagem: Record<Situacao, number> }) {
  const router = useRouter();
  const caminho = usePathname();
  const sp = useSearchParams();
  const [pendente, iniciar] = useTransition();

  function mudar(v: Situacao) {
    const q = new URLSearchParams(sp.toString());
    if (v === "todas") q.delete("contas"); else q.set("contas", v);
    iniciar(() => router.push(`${caminho}?${q.toString()}`, { scroll: false }));
  }

  return (
    <div role="group" aria-label="Contas" aria-busy={pendente} className="nao-imprimir flex flex-wrap rounded-xl border border-borda bg-superficie p-1">
      {SITUACOES.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => mudar(s.id)}
          aria-pressed={valor === s.id}
          className={
            "rounded-lg px-3 py-1.5 text-sm transition " +
            (valor === s.id ? "bg-marca font-medium text-white dark:bg-online dark:text-marca" : "text-tinta-2 hover:bg-fundo hover:text-tinta")
          }
        >
          {s.rotulo} <span className="num opacity-75">({contagem[s.id]})</span>
        </button>
      ))}
    </div>
  );
}

