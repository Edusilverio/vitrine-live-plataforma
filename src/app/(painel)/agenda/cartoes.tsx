import Link from "next/link";

/** Cartão de indicador (painel, alertas e performance da operação). */
export function Numero({ rotulo, valor, detalhe, alerta = false }: { rotulo: string; valor: string; detalhe?: string; alerta?: boolean }) {
  return (
    <div className="rounded-2xl border border-borda bg-superficie p-4">
      <p className="text-xs text-tinta-3">{rotulo}</p>
      <p className={"num mt-1 text-2xl font-semibold " + (alerta ? "text-critico" : "text-tinta")}>{alerta && <span aria-hidden className="mr-1 text-lg">⚠</span>}{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-tinta-3">{detalhe}</p>}
    </div>
  );
}

/** Barra horizontal com rótulo e valor escritos (a cor nunca é a única pista). */
export function Barra({ rotulo, valor, pct, detalhe }: { rotulo: string; valor: string; pct: number | null; detalhe?: string }) {
  return (
    <li className="py-2">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium text-tinta">{rotulo}</span>
        <span className="num text-tinta-2">{valor}{detalhe && <span className="ml-2 text-xs text-tinta-3">{detalhe}</span>}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-fundo" aria-hidden>
        <div className="h-full rounded-full bg-online" style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%` }} />
      </div>
    </li>
  );
}

export function Abas({ itens, atual }: { itens: { chave: string; nome: string; href: string }[]; atual: string }) {
  return (
    <nav aria-label="Seções" className="mb-4 flex flex-wrap gap-1 rounded-xl bg-fundo p-1 sm:w-fit">
      {itens.map((a) => (
        <Link key={a.chave} href={a.href} aria-current={atual === a.chave ? "page" : undefined}
          className={"rounded-lg px-3 py-1.5 text-sm font-medium transition " + (atual === a.chave ? "bg-superficie text-online shadow-sm" : "text-tinta-2 hover:text-tinta")}>{a.nome}</Link>
      ))}
    </nav>
  );
}

export const COR_PRIORIDADE: Record<string, string> = {
  Crítico: "bg-[#fcebec] text-[#a52229] dark:bg-[#4a2c30] dark:text-[#ffaaa9]",
  "Prioridade alta": "bg-amarelo-store text-[#6b4a00] dark:bg-[#3a2c0a] dark:text-amarelo-friend",
  Atenção: "bg-realce text-online",
};
export const horasRestantes = (h: number) => (h < 1 ? `${Math.max(0, Math.round(h * 60))} min` : `${Math.floor(h)} h${Math.round((h % 1) * 60) ? ` ${Math.round((h % 1) * 60)} min` : ""}`);
export const horasDe = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`; };
