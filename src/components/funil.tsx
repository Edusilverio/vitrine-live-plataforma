import { div, fmt } from "@/lib/formato";
import type { Agregado } from "@/lib/metricas";
import { Variacao } from "./ui";

/** Funil visualização → clique → pedido, com CTR/CTOR entre as etapas. */
export function Funil({ a, b, detalhado = false }: { a: Agregado; b: Agregado; detalhado?: boolean }) {
  const etapas = [
    ...(detalhado ? [{ rotulo: "Impressões de produto", valor: a.impressoes_produto }] : []),
    { rotulo: "Visualizações", valor: a.visualizacoes },
    { rotulo: "Cliques no produto", valor: a.cliques_produto, taxa: div(a.cliques_produto, a.visualizacoes), taxaAnt: div(b.cliques_produto, b.visualizacoes), nomeTaxa: "CTR" },
    { rotulo: "Pedidos pagos", valor: a.pedidos, taxa: div(a.pedidos, a.cliques_produto), taxaAnt: div(b.pedidos, b.cliques_produto), nomeTaxa: "CTOR" },
  ];
  const max = Math.max(1, ...etapas.map((e) => e.valor));
  return (
    <div className="space-y-5">
      {etapas.map((e, i) => (
        <div key={e.rotulo}>
          {i > 0 && "taxa" in e && e.taxa !== undefined && (
            <div className="mb-2 flex items-center gap-2 pl-1 text-xs text-tinta-2">
              <span aria-hidden className="text-tinta-3">↓</span>
              <span className="num font-medium text-tinta">{fmt(e.taxa, "pct")}</span> {e.nomeTaxa}
              <Variacao atual={e.taxa} anterior={e.taxaAnt ?? null} compacta />
            </div>
          )}
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-tinta-2">{e.rotulo}</span>
            <span className="num font-semibold text-tinta">{fmt(e.valor, "int")}</span>
          </div>
          <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-grade" aria-hidden>
            <div className="h-full rounded-full bg-online" style={{ width: `${Math.max(0.8, (e.valor / max) * 100)}%` }} />
          </div>
        </div>
      ))}
      <div className="rounded-xl bg-fundo px-4 py-3 text-sm">
        <div className="flex items-baseline justify-between">
          <span className="text-tinta-2">Espectador → comprador</span>
          <span className="num font-semibold text-online">{fmt(div(a.clientes, a.espectadores), "pct2")}</span>
        </div>
        <div className="num mt-0.5 text-xs text-tinta-3">
          {fmt(a.clientes, "int")} compradores de {fmt(a.espectadores, "int")} espectadores
        </div>
      </div>
    </div>
  );
}
