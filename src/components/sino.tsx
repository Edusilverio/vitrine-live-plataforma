"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type Aviso = { id: string; titulo: string; texto: string; link: string; criadoEm: string; lida: boolean };
type Resposta = { avisos: Aviso[]; naoLidas: number; pendencias: number; itens?: { texto: string; link: string }[] };

const ha = (iso: string) => {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.floor(min / 60)} h`;
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
};

/** Sininho do topo: avisos (equipe, solicitações, pós-live) e o que espera pela pessoa. Atualiza a cada minuto e quando a aba volta ao foco. */
export function Sino() {
  const [r, setR] = useState<Resposta | null>(null);
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const ler = useCallback(() => {
    fetch("/api/notificacoes", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).then((j) => j && setR(j)).catch(() => {});
  }, []);
  useEffect(() => {
    ler();
    const t = setInterval(ler, 60_000);
    const foco = () => document.visibilityState === "visible" && ler();
    document.addEventListener("visibilitychange", foco);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", foco); };
  }, [ler]);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", esc); };
  }, [aberto]);

  const total = (r?.naoLidas ?? 0) + (r?.pendencias ?? 0);
  const abrir = () => {
    const novo = !aberto;
    setAberto(novo);
    if (novo && r?.naoLidas) fetch("/api/notificacoes", { method: "POST" }).then(() => setTimeout(ler, 400)).catch(() => {});
  };

  return (
    <div ref={caixa} className="relative">
      <button type="button" onClick={abrir} aria-expanded={aberto} aria-haspopup="dialog" title="Avisos"
        className="relative rounded-lg p-2 text-tinta-2 transition hover:bg-fundo hover:text-online">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-[19px]" aria-hidden>
          <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z" /><path d="M10 20a2 2 0 0 0 4 0" />
        </svg>
        <span className="sr-only">Avisos{total ? `: ${total} novo${total === 1 ? "" : "s"}` : ""}</span>
        {total > 0 && <span className="num absolute -top-0.5 -right-0.5 min-w-[18px] rounded-full bg-critico px-1 text-center text-[11px] leading-[18px] font-semibold text-white">{total > 99 ? "99+" : total}</span>}
      </button>
      {aberto && (
        <div role="dialog" aria-label="Avisos" className="absolute right-0 z-40 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-borda bg-superficie shadow-xl">
          <div className="flex items-center justify-between border-b border-grade px-4 py-3">
            <span className="font-semibold text-online">Avisos</span>
            <Link href="/agenda/solicitacoes" onClick={() => setAberto(false)} className="text-xs text-tinta-2 hover:text-online">Solicitações</Link>
          </div>
          {r?.itens?.map((p) => (
            <Link key={p.link} href={p.link} onClick={() => setAberto(false)} className="flex items-center justify-between gap-3 border-b border-grade bg-amarelo-store/50 px-4 py-3 text-sm transition hover:brightness-95 dark:bg-[#3a2c0a]">
              <span className="font-medium text-tinta">{p.texto}</span>
              <span aria-hidden className="text-tinta-2">→</span>
            </Link>
          ))}
          <ul className="max-h-[60vh] divide-y divide-grade overflow-y-auto">
            {r?.avisos.length ? r.avisos.map((a) => (
              <li key={a.id}>
                <Link href={a.link || "#"} onClick={() => setAberto(false)} className={"block px-4 py-3 transition hover:bg-fundo " + (a.lida ? "" : "bg-realce/40")}>
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-tinta">{!a.lida && <span className="mr-1.5 inline-block size-2 rounded-full bg-livestream align-middle" aria-label="novo" />}{a.titulo}</span>
                    <span className="shrink-0 text-[11px] text-tinta-3">{ha(a.criadoEm)}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-tinta-2">{a.texto}</span>
                </Link>
              </li>
            )) : <li className="px-4 py-6 text-center text-sm text-tinta-2">{r ? "Nenhum aviso por enquanto." : "Carregando…"}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
