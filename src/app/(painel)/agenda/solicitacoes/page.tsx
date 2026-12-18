import Link from "next/link";
import { CabecalhoPagina } from "@/components/ui";
import { listarEstudios, listarMarcas } from "@/lib/dados/estudios";
import { ABERTAS, br, listarSolicitacoes, minutosUteis, NOME_TIPO_SOL, precisaDeMim, SLA } from "@/lib/dados/solicitacoes";
import { linkPrimario } from "../../estudios/comum";
import { acessoSolicitacoes } from "../comum";
import { COR_SOL } from "../visual";

export const metadata = { title: "Solicitações · Vitrine Live" };

const FILTROS = [["acao", "Precisa de você"], ["abertas", "Em aberto"], ["minhas", "Meus pedidos"], ["todas", "Todas"]] as const;
const fmtHora = (d: Date | null) => (d ? new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 16).replace(/(\d{4})-(\d{2})-(\d{2})T/, "$3/$2 ") : "—");
const fmtResta = (min: number) => (min < 60 ? `${min} min úteis` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, "0") : ""} úteis`);

export default async function PaginaSolicitacoes({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const acesso = await acessoSolicitacoes();
  const { u, sol } = acesso;
  const [todas, estudios, marcas] = await Promise.all([listarSolicitacoes(), listarEstudios(), listarMarcas()]);
  const visiveis = sol.aprovar ? todas : todas.filter((s) => s.solicitante.toLowerCase() === u.email.toLowerCase());
  const acao = visiveis.filter((s) => precisaDeMim(s, u.email, sol.aprovar));
  const pedido = (await searchParams).f;
  const f = FILTROS.some(([k]) => k === pedido) ? pedido! : acao.length ? "acao" : "abertas";
  const lista = f === "acao" ? acao : f === "abertas" ? visiveis.filter((s) => ABERTAS.includes(s.status)) : f === "minhas" ? visiveis.filter((s) => s.solicitante.toLowerCase() === u.email.toLowerCase()) : visiveis;
  const restam = await Promise.all(lista.map((s) => (ABERTAS.includes(s.status) && s.vencimento ? minutosUteis(s.vencimento) : Promise.resolve(null))));
  const est = (id: string) => estudios.find((e) => e.id === id)?.nome ?? "—";
  const marca = (id: string) => marcas.find((m) => m.id === id)?.nome ?? "—";
  const contagem: Record<string, number> = { acao: acao.length, abertas: visiveis.filter((s) => ABERTAS.includes(s.status)).length };

  return (
    <>
      <CabecalhoPagina exportar={false} titulo="Solicitações"
        subtitulo={`Pedidos de nova live, alteração e cancelamento. Resposta em até ${SLA.horasUteis} horas úteis (seg. a sex., 9h–18h), nunca depois de 48 h antes da live.`}
        direita={sol.live ? <Link href="/agenda/solicitacoes/nova" className={linkPrimario}>+ Solicitar live</Link> : undefined} />
      <nav aria-label="Filtro" className="mb-4 flex flex-wrap gap-1 rounded-xl bg-fundo p-1 sm:w-fit">
        {FILTROS.filter(([k]) => k !== "minhas" || sol.aprovar).map(([k, nome]) => (
          <Link key={k} href={`/agenda/solicitacoes?f=${k}`} aria-current={f === k ? "page" : undefined}
            className={"rounded-lg px-3 py-1.5 text-sm font-medium transition " + (f === k ? "bg-superficie text-online shadow-sm" : "text-tinta-2 hover:text-tinta")}>
            {nome}{contagem[k] ? <span className="num ml-1.5 rounded-full bg-livestream px-1.5 text-xs text-marca">{contagem[k]}</span> : null}
          </Link>
        ))}
      </nav>
      {lista.length ? (
        <div className="overflow-x-auto rounded-2xl border border-borda bg-superficie">
          <table className="w-full min-w-[900px] text-sm">
            <caption className="sr-only">Solicitações</caption>
            <thead className="border-b border-borda text-left text-xs text-tinta-3">
              <tr>{["Pedido", "Marca", "Quando", "Estúdio", "Situação", "Prazo", "Pedido por"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-grade">
              {lista.map((s, i) => {
                const r = restam[i];
                const urgente = r != null && r <= SLA.urgenteH * 60;
                return (
                  <tr key={s.id} className="transition hover:bg-fundo">
                    <td className="px-4 py-2.5"><Link href={`/agenda/solicitacoes/${s.id}`} className="font-medium text-online hover:underline">{NOME_TIPO_SOL[s.tipo]}</Link></td>
                    <td className="px-4 py-2.5">{marca(s.marcaId)}</td>
                    <td className="num px-4 py-2.5 whitespace-nowrap">{br(s.data).slice(0, 5)} {s.inicio}–{s.fim}</td>
                    <td className="px-4 py-2.5 text-tinta-2">{est(s.estudioId)}</td>
                    <td className="px-4 py-2.5"><span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${COR_SOL[s.status]}`}>{s.status}</span></td>
                    <td className="num px-4 py-2.5 whitespace-nowrap">
                      {r == null ? <span className="text-tinta-3">—</span> : <>
                        <span className={urgente ? "font-semibold text-critico" : "text-tinta-2"}>{urgente && "⚠ "}{fmtResta(r)}</span>
                        <span className="block text-xs text-tinta-3">até {fmtHora(s.vencimento)}</span>
                      </>}
                    </td>
                    <td className="px-4 py-2.5 text-tinta-2">{s.solicitanteNome || s.solicitante}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <div className="rounded-2xl border border-borda bg-superficie p-6 text-sm text-tinta-2">{f === "acao" ? "Nada esperando por você." : "Nenhuma solicitação aqui."}</div>}
    </>
  );
}
