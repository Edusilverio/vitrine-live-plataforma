import type { Historico } from "@/lib/auth/perfis";

const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

/** Últimas alterações (quem, quando e o que mudou). */
export function ListaHistorico({ itens }: { itens: Historico[] }) {
  if (!itens.length) return <p className="text-sm text-tinta-3">Nenhuma alteração registrada ainda. O histórico começa a contar a partir de 15/12/2026.</p>;
  return (
    <ol className="space-y-3">
      {itens.map((h, i) => (
        <li key={i} className="relative border-l-2 border-grade pl-4">
          <span aria-hidden className="absolute top-1.5 -left-[5px] size-2 rounded-full bg-online" />
          <p className="num text-xs text-tinta-3">{quando(h.em)} · {h.por}</p>
          <ul className="mt-0.5 space-y-0.5 text-sm text-tinta">
            {h.mudancas.map((m, j) => <li key={j} className="break-words">{m}</li>)}
          </ul>
        </li>
      ))}
    </ol>
  );
}
