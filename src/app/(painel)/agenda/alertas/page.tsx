import Link from "next/link";
import { redirect } from "next/navigation";
import { CabecalhoPagina } from "@/components/ui";
import { pode } from "@/lib/auth/papeis";
import { hojeSP, lerPeriodo, somarDias } from "@/lib/dados/agenda";
import { listarEstudios, listarMarcas } from "@/lib/dados/estudios";
import { alertasOperacionais, LIMITES_ALERTA_H } from "@/lib/dados/operacao";
import { COR_PRIORIDADE, horasRestantes, Numero } from "../cartoes";
import { acessoAgenda } from "../comum";
import { br, COR_STATUS, diaCurto } from "../visual";

export const metadata = { title: "Alertas operacionais · Vitrine Live" };

export default async function PaginaAlertas({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { u, editarEm } = await acessoAgenda();
  if (!pode(u.acessos, "alertas:ver")) redirect("/sem-acesso");
  const sp = await searchParams;
  const hoje = hojeSP();
  const [estudios, marcas, { itens }] = await Promise.all([listarEstudios(), listarMarcas(), lerPeriodo(hoje, somarDias(hoje, 4))]);
  const est = (id: string) => estudios.find((e) => e.id === id)?.nome ?? "—";
  const marca = (x: { marcaId: string; descricao: string }) => marcas.find((m) => m.id === x.marcaId)?.nome || x.descricao || "—";
  const todos = alertasOperacionais(itens);
  const alertas = todos.filter((a) => !sp.e || a.live.estudioId === sp.e);
  const conta = (p: string) => alertas.filter((a) => a.prioridade === p).length;

  return (
    <>
      <CabecalhoPagina exportar={false} titulo="Alertas operacionais"
        subtitulo={`Lives das próximas ${LIMITES_ALERTA_H.atencao} h com live seller ou equipe operacional ainda a definir. Crítico: até ${LIMITES_ALERTA_H.critico} h; prioridade alta: até ${LIMITES_ALERTA_H.alta} h.`} />
      <form className="mb-5 flex items-center gap-2" action="/agenda/alertas">
        <label className="sr-only" htmlFor="f-estudio">Estúdio</label>
        <select id="f-estudio" name="e" defaultValue={sp.e ?? ""} className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-tinta">
          <option value="">Todos os estúdios</option>
          {estudios.filter((e) => e.ativo).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
        <button className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm font-medium text-tinta hover:bg-fundo">Filtrar</button>
      </form>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Numero rotulo="Alertas ativos" valor={String(alertas.length)} detalhe={`Próximas ${LIMITES_ALERTA_H.atencao} h`} alerta={alertas.length > 0} />
        <Numero rotulo="Críticos" valor={String(conta("Crítico"))} detalhe={`Até ${LIMITES_ALERTA_H.critico} h`} alerta={conta("Crítico") > 0} />
        <Numero rotulo="Prioridade alta" valor={String(conta("Prioridade alta"))} detalhe={`De ${LIMITES_ALERTA_H.critico} a ${LIMITES_ALERTA_H.alta} h`} />
        <Numero rotulo="Atenção" valor={String(conta("Atenção"))} detalhe={`De ${LIMITES_ALERTA_H.alta} a ${LIMITES_ALERTA_H.atencao} h`} />
      </div>
      {alertas.length ? (
        <div className="overflow-x-auto rounded-2xl border border-borda bg-superficie">
          <table className="w-full min-w-[860px] text-sm">
            <caption className="sr-only">Lives com equipe a definir, da mais próxima para a mais distante</caption>
            <thead className="border-b border-borda text-left text-xs text-tinta-3">
              <tr>{["Prioridade", "Live", "Quando", "Falta", "Estúdio", "Pendências", "Status"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-grade">
              {alertas.map((a) => (
                <tr key={a.live.id} className="transition hover:bg-fundo">
                  <td className="px-4 py-2.5"><span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${COR_PRIORIDADE[a.prioridade]}`}>{a.prioridade === "Crítico" && "⚠ "}{a.prioridade}</span></td>
                  <td className="px-4 py-2.5">
                    <Link href={`/agenda/${encodeURIComponent(a.live.id)}`} className="font-medium text-online hover:underline">{marca(a.live)}</Link>
                    {editarEm(a.live.estudioId) && <span className="ml-2 text-xs text-tinta-3">(abra para definir a equipe)</span>}
                  </td>
                  <td className="num px-4 py-2.5 whitespace-nowrap">{diaCurto(a.live.data)} {br(a.live.data).slice(0, 5)} {a.live.inicio}–{a.live.fim}</td>
                  <td className="num px-4 py-2.5 whitespace-nowrap text-tinta-2">{horasRestantes(a.horas)}</td>
                  <td className="px-4 py-2.5 text-tinta-2">{est(a.live.estudioId)}</td>
                  <td className="px-4 py-2.5 text-tinta-2">{a.pendencias.join(" · ")}</td>
                  <td className="px-4 py-2.5"><span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${COR_STATUS[a.live.status]}`}>{a.live.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="rounded-2xl border border-borda bg-superficie p-6 text-sm text-tinta-2">Nenhuma live nas próximas {LIMITES_ALERTA_H.atencao} h com equipe a definir.</div>}
      <p className="mt-4 text-xs text-tinta-3">Conta como “a definir” o campo vazio ou preenchido com “a definir”, “a confirmar”, “pendente”, “TBD”, “-” ou “?”. A equipe operacional só gera alerta quando especialista, moderador e técnico de AV estão todos a definir.</p>
    </>
  );
}
