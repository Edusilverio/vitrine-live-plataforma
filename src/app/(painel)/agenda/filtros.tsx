"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export type Visao = "dia" | "semana" | "lista";

/** Barra da agenda: visão, navegação por data, estúdio e canceladas (tudo na URL). */
export function FiltrosAgenda({ visao, data, anterior, proxima, hoje, estudios, estudio, canceladas }: {
  visao: Visao; data: string; anterior: string; proxima: string; hoje: string;
  estudios: { id: string; nome: string }[]; estudio: string; canceladas: boolean;
}) {
  const router = useRouter();
  const caminho = usePathname();
  const atuais = useSearchParams();
  const url = (mudar: Record<string, string | null>) => {
    const p = new URLSearchParams(atuais.toString());
    for (const [k, v] of Object.entries(mudar)) if (v === null || v === "") p.delete(k); else p.set(k, v);
    return `${caminho}?${p.toString()}`;
  };
  const aba = (v: Visao, rotulo: string) => (
    <Link href={url({ v })} aria-current={v === visao ? "page" : undefined}
      className={"rounded-md px-3 py-1.5 text-sm font-medium transition " + (v === visao ? "bg-superficie text-online shadow-sm" : "text-tinta-2 hover:text-tinta")}>{rotulo}</Link>
  );
  const nav = "flex size-9 items-center justify-center rounded-lg border border-borda bg-superficie text-tinta-2 transition hover:bg-fundo hover:text-tinta";
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <div role="tablist" aria-label="Visão da agenda" className="flex gap-1 rounded-lg bg-fundo p-1">
        {aba("dia", "Dia")}{aba("semana", "Semana")}{aba("lista", "Lista")}
      </div>
      <div className="flex items-center gap-1.5">
        <Link href={url({ d: anterior })} className={nav} aria-label="Período anterior">‹</Link>
        <Link href={url({ d: hoje })} className="rounded-lg border border-borda bg-superficie px-3 py-1.5 text-sm font-medium text-tinta transition hover:bg-fundo">Hoje</Link>
        <Link href={url({ d: proxima })} className={nav} aria-label="Próximo período">›</Link>
        <input type="date" aria-label="Ir para a data" value={data} onChange={(e) => e.target.value && router.push(url({ d: e.target.value }))}
          className="ml-1 rounded-lg border border-borda bg-superficie px-2.5 py-1.5 text-sm text-tinta" />
      </div>
      <select aria-label="Estúdio" value={estudio} onChange={(e) => router.push(url({ e: e.target.value || null }))}
        className="rounded-lg border border-borda bg-superficie px-2.5 py-2 text-sm text-tinta">
        <option value="">Todos os estúdios</option>
        {estudios.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
      </select>
      <label className="flex items-center gap-2 text-sm text-tinta-2">
        <input type="checkbox" checked={canceladas} onChange={(e) => router.push(url({ c: e.target.checked ? "1" : null }))} className="size-4 accent-[#2b2f77]" />
        Mostrar canceladas
      </label>
    </div>
  );
}
