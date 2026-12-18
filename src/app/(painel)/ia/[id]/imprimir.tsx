"use client";

export function BotaoImprimir() {
  return <button type="button" onClick={() => window.print()} className="rounded-lg border border-borda px-3 py-1.5 text-sm text-tinta-2 hover:bg-fundo">Imprimir / PDF</button>;
}
