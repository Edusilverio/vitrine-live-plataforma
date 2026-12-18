import Link from "next/link";
import { CabecalhoPagina } from "@/components/ui";
import { hojeSP, lerPeriodo, somarDias } from "@/lib/dados/agenda";
import { listarEstudios, listarMarcas } from "@/lib/dados/estudios";
import { diaSP, feedbacksAtrasados, fimDaLive, inicioAlertas, lerPosLive, ocorrenciasAbertas, prazoPendencia, PRAZO_FEEDBACK_H, situacao } from "@/lib/dados/poslive";
import { acessoPosLive } from "../comum";
import { br, COR_POS, COR_STATUS } from "../visual";

export const metadata = { title: "Pós-live · Vitrine Live" };

const FILTROS = [["todas", "Todas"], ["aguardando", "Aguardando feedback"], ["atrasados", "Atrasados"], ["concluidos", "Concluídos"], ["sem_realizacao", "Falta registrar a realização"], ["canceladas", "Canceladas"]] as const;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;
const mesVizinho = (m: string, n: number) => { const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const fmtPrazo = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 16).replace(/(\d{4})-(\d{2})-(\d{2})T/, "$3/$2 ");

function Numero({ rotulo, valor, detalhe, alerta = false }: { rotulo: string; valor: string; detalhe?: string; alerta?: boolean }) {
  return (
    <div className="rounded-2xl border border-borda bg-superficie p-4">
      <p className="text-xs text-tinta-3">{rotulo}</p>
      <p className={"num mt-1 text-2xl font-semibold " + (alerta ? "text-critico" : "text-tinta")}>{alerta && <span aria-hidden className="mr-1 text-lg">⚠</span>}{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-tinta-3">{detalhe}</p>}
    </div>
  );
}

export default async function PaginaPosLive({ searchParams }: { searchParams: Promise<{ m?: string; e?: string; s?: string }> }) {
  const { u, pos } = await acessoPosLive();
  const sp = await searchParams;
  const hoje = hojeSP();
  const mes = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : hoje.slice(0, 7);
  const de = `${mes}-01`, ate = somarDias(`${mesVizinho(mes, 1)}-01`, -1);
  const filtro = FILTROS.some(([k]) => k === sp.s) ? sp.s! : "todas";
  const cuida = (e: string) => pos.preencherEm(e) || pos.editarEm(e);
  const desde = inicioAlertas(u);
  const [estudios, marcas, { itens }, { feedbacks, ocorrencias }, atrasados, abertas] = await Promise.all([
    listarEstudios(), listarMarcas(), lerPeriodo(de, ate), lerPosLive(de, ate), feedbacksAtrasados(pos.ver ? () => true : cuida, desde), ocorrenciasAbertas(),
  ]);
  const est = (id: string) => estudios.find((e) => e.id === id)?.nome ?? "—";
  const marca = (x: { marcaId: string; descricao: string }) => marcas.find((m) => m.id === x.marcaId)?.nome || x.descricao || "—";
  const agora = Date.now();
  const lives = itens
    .filter((x) => x.tipo === "LIVE" && x.data >= de && x.data <= ate && pos.verEm(x.estudioId) && (!sp.e || x.estudioId === sp.e) && (x.status === "Cancelada" || fimDaLive(x) <= agora))
    .map((x) => ({ x, ...situacao(x, feedbacks.get(x.id), agora, desde), ocs: ocorrencias.filter((o) => o.liveId === x.id) }))
    .sort((a, b) => b.x.data.localeCompare(a.x.data) || b.x.inicio.localeCompare(a.x.inicio));
  const realizadas = lives.filter((l) => l.x.status === "Realizada");
  const concluidos = realizadas.filter((l) => l.s === "Concluído").length;
  const lista = lives.filter((l) => filtro === "todas" || (filtro === "aguardando" && (l.s === "Aguardando feedback" || l.s === "Rascunho")) || (filtro === "atrasados" && l.atrasado)
    || (filtro === "concluidos" && l.s === "Concluído") || (filtro === "sem_realizacao" && l.s === "Falta registrar a realização") || (filtro === "canceladas" && l.x.status === "Cancelada"));
  const minutosPerdidos = lives.flatMap((l) => l.ocs).reduce((s, o) => s + o.minutosPerdidos, 0);
  const pend = abertas.filter((o) => pos.verEm(o.estudioId) || o.responsavel.toLowerCase() === u.email.toLowerCase()).sort((a, b) => a.prazo.localeCompare(b.prazo));
  const link = (q: Record<string, string | undefined>) => "/agenda/poslive?" + new URLSearchParams(Object.entries({ m: mes, e: sp.e, s: filtro, ...q }).filter(([, v]) => v) as [string, string][]);

  return (
    <>
      <CabecalhoPagina exportar={false} titulo="Pós-live" subtitulo={`Feedback e ocorrências depois de cada live. O feedback vence ${PRAZO_FEEDBACK_H} h depois do fim da live.`}
        direita={u.acessos.root || u.perfil === "admin" ? <Link href="/agenda/poslive/tipos" className="rounded-lg border border-borda bg-superficie px-4 py-2.5 text-sm font-medium text-tinta hover:bg-fundo">Tipos de ocorrência</Link> : undefined} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-borda bg-superficie p-1">
          <Link href={link({ m: mesVizinho(mes, -1) })} className="rounded-lg px-2.5 py-1.5 text-tinta-2 hover:bg-fundo" aria-label="Mês anterior">‹</Link>
          <span className="min-w-[150px] text-center text-sm font-medium text-tinta">{nomeMes(mes)}</span>
          <Link href={link({ m: mesVizinho(mes, 1) })} className="rounded-lg px-2.5 py-1.5 text-tinta-2 hover:bg-fundo" aria-label="Próximo mês">›</Link>
        </div>
        <form className="flex items-center gap-2" action="/agenda/poslive">
          <input type="hidden" name="m" value={mes} /><input type="hidden" name="s" value={filtro} />
          <label className="sr-only" htmlFor="f-estudio">Estúdio</label>
          <select id="f-estudio" name="e" defaultValue={sp.e ?? ""} className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-tinta">
            <option value="">Todos os estúdios</option>
            {estudios.filter((e) => pos.verEm(e.id)).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
          <button className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm font-medium text-tinta hover:bg-fundo">Filtrar</button>
        </form>
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Numero rotulo="Lives realizadas no mês" valor={String(realizadas.length)} detalhe={`${lives.filter((l) => l.s === "Falta registrar a realização").length} sem realização registrada`} />
        <Numero rotulo="Feedbacks concluídos" valor={String(concluidos)} detalhe={`${realizadas.length - concluidos} aguardando`} />
        <Numero rotulo="Taxa de preenchimento" valor={realizadas.length ? `${Math.round((100 * concluidos) / realizadas.length)}%` : "—"} />
        <Numero rotulo="Feedbacks atrasados" valor={String(atrasados.length)} detalhe={`Todos os meses, lives desde ${br(diaSP(desde))}`} alerta={atrasados.length > 0} />
        <Numero rotulo="Ocorrências no mês" valor={String(lives.reduce((s, l) => s + l.ocs.length, 0))} detalhe={`${minutosPerdidos} min perdidos`} />
      </div>
      {pend.length > 0 && (
        <section className="mb-5 rounded-2xl border border-borda bg-superficie p-5">
          <h2 className="mb-3 text-lg font-semibold text-online">Ações pendentes das ocorrências</h2>
          <ul className="divide-y divide-grade">
            {pend.map((o) => {
              const vencida = prazoPendencia(o.prazo) <= agora;
              return (
                <li key={o.id} className="flex flex-wrap items-baseline gap-x-5 gap-y-1 py-2.5 text-sm">
                  <Link href={`/agenda/poslive/${encodeURIComponent(o.liveId)}#oc-${o.id}`} className="font-medium text-online hover:underline">{o.acaoPendente.slice(0, 90) || `${o.categoria} / ${o.tipo}`}</Link>
                  <span className="text-tinta-2">{o.responsavelNome || o.responsavel}</span>
                  <span className={"num " + (vencida ? "font-semibold text-critico" : "text-tinta-2")}>{vencida && "⚠ Vencida · "}prazo {br(o.prazo)}</span>
                  <span className="text-xs text-tinta-3">{o.situacao} · live de {br(o.data)} · {est(o.estudioId)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <nav aria-label="Filtro" className="mb-4 flex flex-wrap gap-1 rounded-xl bg-fundo p-1 sm:w-fit">
        {FILTROS.map(([k, nome]) => (
          <Link key={k} href={link({ s: k })} aria-current={filtro === k ? "page" : undefined}
            className={"rounded-lg px-3 py-1.5 text-sm font-medium transition " + (filtro === k ? "bg-superficie text-online shadow-sm" : "text-tinta-2 hover:text-tinta")}>{nome}</Link>
        ))}
      </nav>
      {lista.length ? (
        <div className="overflow-x-auto rounded-2xl border border-borda bg-superficie">
          <table className="w-full min-w-[860px] text-sm">
            <caption className="sr-only">Lives do mês e situação do pós-live</caption>
            <thead className="border-b border-borda text-left text-xs text-tinta-3">
              <tr>{["Live", "Quando", "Estúdio", "Live seller", "Status da live", "Pós-live", "Ocorrências"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-grade">
              {lista.map(({ x, s, atrasado, prazo, ocs }) => (
                <tr key={x.id} className="transition hover:bg-fundo">
                  <td className="px-4 py-2.5"><Link href={`/agenda/poslive/${encodeURIComponent(x.id)}`} className="font-medium text-online hover:underline">{marca(x)}</Link></td>
                  <td className="num px-4 py-2.5 whitespace-nowrap">{br(x.data).slice(0, 5)} {x.inicio}–{x.fim}</td>
                  <td className="px-4 py-2.5 text-tinta-2">{est(x.estudioId)}</td>
                  <td className="px-4 py-2.5 text-tinta-2">{feedbacks.get(x.id)?.liveSellerReal || x.liveSeller || "—"}</td>
                  <td className="px-4 py-2.5"><span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${COR_STATUS[x.status]}`}>{x.status}</span></td>
                  <td className="px-4 py-2.5">
                    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${COR_POS[s]}`}>{s}</span>
                    {atrasado && <span className="num ml-2 text-xs font-semibold text-critico">⚠ Atrasado (venceu {fmtPrazo(prazo)})</span>}
                  </td>
                  <td className="num px-4 py-2.5 text-tinta-2">{ocs.length || "—"}{ocs.some((o) => o.situacao !== "Resolvido") && <span className="ml-1 text-xs text-[#6b4a00] dark:text-amarelo-friend">({ocs.filter((o) => o.situacao !== "Resolvido").length} em aberto)</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="rounded-2xl border border-borda bg-superficie p-6 text-sm text-tinta-2">Nenhuma live nesta seleção.</div>}
    </>
  );
}
