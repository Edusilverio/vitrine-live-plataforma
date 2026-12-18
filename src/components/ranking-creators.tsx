import Link from "next/link";
import type { LinhaCreator } from "@/lib/dados/macro";
import { div, fmt } from "@/lib/formato";
import { qsPeriodo, type Periodo } from "@/lib/periodo";
import { Variacao } from "./ui";

/** Maiores creators por GMV, com barra de participação no total. */
export function RankingCreators({ creators, total, periodo, limite = 5 }: {
  creators: LinhaCreator[]; total: number; periodo: Periodo; limite?: number;
}) {
  const top = creators.slice(0, limite);
  if (!top.length) return <p className="py-10 text-center text-sm text-tinta-3">Sem lives no período.</p>;
  return (
    <ol className="space-y-3.5">
      {top.map((c, i) => {
        const parte = div(c.gmv, total) ?? 0;
        return (
          <li key={c.creator} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-x-3">
            <span className="num text-sm text-tinta-3">{i + 1}</span>
            <div className="min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <Link href={`/lives?creator=${encodeURIComponent(c.creator)}&${qsPeriodo(periodo)}`} className="truncate font-medium text-tinta hover:text-online hover:underline">
                  {c.nome}
                </Link>
                <span className="num shrink-0 text-sm font-semibold text-tinta">{fmt(c.gmv, "brl")}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-grade" aria-hidden>
                <div className="h-full rounded-full bg-online" style={{ width: `${Math.max(1, parte * 100)}%` }} />
              </div>
              <div className="num mt-1 flex flex-wrap gap-x-3 text-xs text-tinta-2">
                <span>{fmt(parte, "pct")} do total</span>
                <span>{c.lives} lives</span>
                <span>{fmt(div(c.gmv, c.horas), "brl")}/h</span>
              </div>
            </div>
            <div className="w-16 text-right"><Variacao atual={c.gmv} anterior={c.gmv_anterior || null} compacta /></div>
          </li>
        );
      })}
    </ol>
  );
}
