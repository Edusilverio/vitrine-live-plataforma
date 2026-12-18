"use client";

import { useActionState, useMemo, useState } from "react";
import { fmt } from "@/lib/formato";
import type { Conta, Segmento } from "@/lib/dados/contas";
import { acaoSalvarConta, type EstadoConta } from "./acoes";

const campo = "w-full rounded-lg border border-borda bg-superficie px-2.5 py-1.5 text-sm text-tinta outline-none focus:border-online focus:ring-2 focus:ring-online/15";

function Linha({ c }: { c: Conta }) {
  const [estado, acao, enviando] = useActionState<EstadoConta, FormData>(acaoSalvarConta, {});
  const [seg, setSeg] = useState<Segmento | "">(c.segmento ?? "");
  const [grupo, setGrupo] = useState(c.grupo ?? "");
  const mudou = seg !== (c.segmento ?? "") || (seg !== "" && grupo !== (c.grupo ?? ""));

  return (
    <tr className="align-middle">
      <td className="py-2.5 pr-3">
        <div className="font-medium text-tinta">{c.nome}</div>
        <div className="text-xs text-tinta-3">@{c.conta} · <span className="num">{fmt(c.lives, "int")}</span> lives</div>
      </td>
      <td className="py-2.5 pr-3" colSpan={3}>
        <form action={acao} className="grid grid-cols-[9rem_minmax(10rem,1fr)_auto] items-center gap-2">
          <input type="hidden" name="conta" value={c.conta} />
          <select name="segmento" value={seg} onChange={(e) => setSeg(e.target.value as Segmento | "")} className={campo} aria-label={`Segmento de ${c.nome}`}>
            <option value="">A conferir</option>
            <option value="shopping">Shopping</option>
            <option value="marca">Marca</option>
          </select>
          <input
            name="grupo" value={seg ? grupo : ""} onChange={(e) => setGrupo(e.target.value)} disabled={!seg}
            list={seg === "shopping" ? "lista-shoppings" : "lista-marcas"} placeholder={seg === "shopping" ? "Nome do shopping" : seg === "marca" ? "Nome da marca" : "—"}
            className={campo + " disabled:bg-fundo"} aria-label={`Shopping ou marca de ${c.nome}`}
          />
          <div className="flex min-w-36 items-center gap-2">
            {(mudou || (c.sugerido && c.segmento)) && (
              <button type="submit" disabled={enviando} className="rounded-lg bg-livestream px-3 py-1.5 text-sm font-semibold text-marca hover:bg-livestream-600 disabled:opacity-60">
                {enviando ? "..." : c.sugerido && !mudou ? "Confirmar" : "Salvar"}
              </button>
            )}
            {estado.erro && <span role="alert" className="text-xs text-critico">{estado.erro}</span>}
            {estado.ok && !mudou && <span className="text-xs text-bom">✓ {estado.ok}</span>}
            {!estado.ok && !estado.erro && !mudou && (c.sugerido
              ? <span className="rounded-full bg-amarelo-store px-2 py-0.5 text-[11px] font-medium text-[#6b4a00] dark:bg-[#3a2c0a] dark:text-amarelo-friend">sugestão</span>
              : <span className="text-xs text-tinta-3" title={c.atualizadoPor ?? ""}>conferido</span>)}
          </div>
        </form>
      </td>
    </tr>
  );
}

export function TabelaContas({ contas, shoppings, marcas }: { contas: Conta[]; shoppings: string[]; marcas: string[] }) {
  const [busca, setBusca] = useState("");
  const [so, setSo] = useState<"todas" | "pendentes" | "shopping" | "marca">("todas");
  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return contas.filter((c) =>
      (!b || `${c.nome} ${c.conta} ${c.grupo ?? ""}`.toLowerCase().includes(b)) &&
      (so === "todas" || (so === "pendentes" ? c.sugerido || !c.segmento : c.segmento === so)));
  }, [contas, busca, so]);

  return (
    <div>
      <datalist id="lista-shoppings">{shoppings.map((s) => <option key={s} value={s} />)}</datalist>
      <datalist id="lista-marcas">{marcas.map((s) => <option key={s} value={s} />)}</datalist>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar conta, shopping ou marca..." className={campo + " max-w-72"} />
        <div role="group" aria-label="Mostrar" className="flex flex-wrap rounded-xl border border-borda p-1 text-sm">
          {([["todas", "Todas"], ["pendentes", "A conferir"], ["shopping", "Shoppings"], ["marca", "Marcas"]] as const).map(([v, r]) => (
            <button key={v} type="button" onClick={() => setSo(v)} aria-pressed={so === v}
              className={"rounded-lg px-3 py-1 " + (so === v ? "bg-realce font-medium text-online" : "text-tinta-2 hover:bg-fundo")}>{r}</button>
          ))}
        </div>
        <span className="num text-sm text-tinta-3">{lista.length} contas</span>
      </div>
      <div className="rolagem">
        <table className="w-full min-w-[46rem] text-sm">
          <thead className="text-left text-[11px] tracking-wider text-tinta-3 uppercase">
            <tr><th className="pb-2 font-medium">Conta</th><th className="pb-2 font-medium">Segmento</th><th className="pb-2 font-medium">Shopping / marca</th><th className="pb-2 font-medium" /></tr>
          </thead>
          <tbody className="divide-y divide-grade">
            {lista.map((c) => <Linha key={c.conta + (c.segmento ?? "") + (c.grupo ?? "")} c={c} />)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
