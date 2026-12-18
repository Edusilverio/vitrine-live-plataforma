import Link from "next/link";
import { redirect } from "next/navigation";
import { CabecalhoPagina } from "@/components/ui";
import { pode } from "@/lib/auth/papeis";
import { hojeSP, lerPeriodo, somarDias } from "@/lib/dados/agenda";
import { listarEstudios, listarFeriados, listarMarcas } from "@/lib/dados/estudios";
import { feedbacksAtrasados, inicioAlertas } from "@/lib/dados/poslive";
import { alertasOperacionais, duracaoMin, ocupacaoPeriodo, periodo, vizinho, type TipoPeriodo } from "@/lib/dados/operacao";
import { Barra, COR_PRIORIDADE, horasDe, horasRestantes, Numero } from "../cartoes";
import { acessoAgenda } from "../comum";
import { br, COR_STATUS, diaCurto } from "../visual";

export const metadata = { title: "Painel da operação · Vitrine Live" };

const TIPOS: [TipoPeriodo, string][] = [["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function nomePeriodo(tipo: TipoPeriodo, de: string, ate: string) {
  if (tipo === "dia") return `${diaCurto(de)}, ${br(de)}`;
  if (tipo === "semana") return `${br(de).slice(0, 5)} a ${br(ate)}`;
  return `${MESES[Number(de.slice(5, 7)) - 1]} de ${de.slice(0, 4)}`;
}

export default async function PaginaPainel({ searchParams }: { searchParams: Promise<{ p?: string; d?: string }> }) {
  const { u } = await acessoAgenda();
  if (!pode(u.acessos, "agenda:painel")) redirect("/sem-acesso");
  const sp = await searchParams;
  const hoje = hojeSP();
  const tipo: TipoPeriodo = TIPOS.some(([k]) => k === sp.p) ? (sp.p as TipoPeriodo) : "semana";
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : hoje;
  const { de, ate } = periodo(tipo, dia);
  const verAlertas = pode(u.acessos, "alertas:ver");
  const verFeedback = pode(u.acessos, "feedback:ver");
  // Lê um dia a mais de cada lado (lives que atravessam a meia-noite) e as próximas 72 h para os alertas.
  const fimLeitura = [somarDias(ate, 1), somarDias(hoje, 4)].sort()[1];
  const [estudios, marcas, feriados, agenda, atrasados] = await Promise.all([
    listarEstudios(), listarMarcas(), listarFeriados(), lerPeriodo(somarDias(de, -1), fimLeitura),
    verFeedback ? feedbacksAtrasados(() => true, inicioAlertas(u)) : Promise.resolve([]),
  ]);
  const { itens, bloqueios, reservas } = agenda;
  const ocup = ocupacaoPeriodo(estudios, de, ate, itens, bloqueios, feriados, reservas);
  const est = (id: string) => estudios.find((e) => e.id === id)?.nome ?? "—";
  const marca = (x: { marcaId: string; descricao: string }) => marcas.find((m) => m.id === x.marcaId)?.nome || x.descricao || "—";
  const lives = itens.filter((x) => x.tipo === "LIVE" && x.status !== "Cancelada" && x.data >= de && x.data <= ate)
    .sort((a, b) => a.data.localeCompare(b.data) || a.inicio.localeCompare(b.inicio));
  const semExpediente = [...new Set(lives.map((x) => x.estudioId))].filter((id) => !ocup.estudios.some((e) => e.estudio.id === id && e.capacidade > 0)).map(est);
  const minAgenda = lives.reduce((s, x) => s + duracaoMin(x), 0);
  const minRealizadas = lives.filter((x) => x.status === "Realizada").reduce((s, x) => s + duracaoMin(x), 0);
  const alertas = verAlertas ? alertasOperacionais(itens) : [];
  const porStatus = [["Realizadas", lives.filter((x) => x.status === "Realizada").length], ["Confirmadas", lives.filter((x) => x.status === "Confirmada").length],
    ["Planejadas", lives.filter((x) => x.status === "Planejada").length], ["Outros", lives.filter((x) => !["Realizada", "Confirmada", "Planejada"].includes(x.status)).length]] as const;
  const atencao = alertas.length + atrasados.length;
  const link = (q: Record<string, string>) => "/agenda/painel?" + new URLSearchParams({ p: tipo, d: dia, ...q });

  return (
    <>
      <CabecalhoPagina exportar={false} titulo="Painel da operação" subtitulo="Ocupação dos estúdios, lives do período e pontos que pedem atenção." />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <nav aria-label="Período" className="flex gap-1 rounded-xl bg-fundo p-1">
          {TIPOS.map(([k, nome]) => (
            <Link key={k} href={link({ p: k })} aria-current={tipo === k ? "page" : undefined}
              className={"rounded-lg px-3 py-1.5 text-sm font-medium transition " + (tipo === k ? "bg-superficie text-online shadow-sm" : "text-tinta-2 hover:text-tinta")}>{nome}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-1 rounded-xl border border-borda bg-superficie p-1">
          <Link href={link({ d: vizinho(tipo, dia, -1) })} className="rounded-lg px-2.5 py-1.5 text-tinta-2 hover:bg-fundo" aria-label="Período anterior">‹</Link>
          <span className="min-w-[170px] text-center text-sm font-medium text-tinta">{nomePeriodo(tipo, de, ate)}</span>
          <Link href={link({ d: vizinho(tipo, dia, 1) })} className="rounded-lg px-2.5 py-1.5 text-tinta-2 hover:bg-fundo" aria-label="Próximo período">›</Link>
        </div>
        {(dia !== hoje) && <Link href={link({ d: hoje })} className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm font-medium text-tinta hover:bg-fundo">Hoje</Link>}
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Numero rotulo="Taxa de ocupação" valor={ocup.ocupacao === null ? "—" : `${ocup.ocupacao}%`} detalhe={`${ocup.ocupados} de ${ocup.capacidade} slots nominais`} />
        <Numero rotulo="Lives na agenda" valor={String(lives.length)} detalhe="Sem as canceladas" />
        <Numero rotulo="Horas na agenda" valor={horasDe(minAgenda)} detalhe={`Realizadas: ${horasDe(minRealizadas)}`} />
        <Numero rotulo="Slots disponíveis" valor={String(ocup.livres)} detalhe="Janelas livres de 3 h com montagem" />
        <Numero rotulo="Capacidade comercial" valor={String(ocup.capacidade)} detalhe="Slots nominais dos estúdios ativos" />
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-borda bg-superficie p-5 lg:col-span-2">
          <h2 className="mb-2 text-lg font-semibold text-online">Ocupação por estúdio</h2>
          {ocup.estudios.length ? (
            <ul className="divide-y divide-grade">
              {ocup.estudios.map((e) => <Barra key={e.estudio.id} rotulo={e.estudio.nome} pct={e.ocupacao} valor={e.ocupacao === null ? "sem expediente" : `${e.ocupacao}%`} detalhe={`${e.ocupados}/${e.capacidade} slots · ${e.livres} livres`} />)}
            </ul>
          ) : <p className="text-sm text-tinta-2">Nenhum estúdio com expediente no período.</p>}
          {semExpediente.length > 0 && <p className="mt-2 text-xs text-tinta-3">Fora da ocupação (sem horário de funcionamento cadastrado no período): {semExpediente.join(", ")}.</p>}
        </section>
        <div className="flex flex-col gap-4">
          <section className="rounded-2xl border border-borda bg-superficie p-5">
            <h2 className="mb-1 text-lg font-semibold text-online">Atenção operacional</h2>
            <p className={"num text-2xl font-semibold " + (atencao ? "text-critico" : "text-tinta")}>{atencao ? <><span aria-hidden className="mr-1 text-lg">⚠</span>{atencao}</> : "Nada pendente"}</p>
            <ul className="mt-2 space-y-1 text-sm text-tinta-2">
              {verAlertas && <li><Link href="/agenda/alertas" className="hover:underline">{alertas.length} live(s) nas próximas 72 h com equipe a definir</Link></li>}
              {verFeedback && <li><Link href="/agenda/poslive?s=atrasados" className="hover:underline">{atrasados.length} feedback(s) de pós-live atrasado(s)</Link></li>}
            </ul>
          </section>
          <section className="rounded-2xl border border-borda bg-superficie p-5">
            <h2 className="mb-2 text-lg font-semibold text-online">Lives por status</h2>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {porStatus.map(([nome, n]) => <div key={nome} className="rounded-lg bg-fundo px-3 py-2"><dt className="text-xs text-tinta-3">{nome}</dt><dd className="num text-lg font-semibold text-tinta">{n}</dd></div>)}
            </dl>
          </section>
        </div>
      </div>

      {verAlertas && (
        <section className="mb-5 rounded-2xl border border-borda bg-superficie p-5">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold text-online">Próximas pendências</h2>
            <Link href="/agenda/alertas" className="text-sm font-medium text-online hover:underline">Ver todos os alertas</Link>
          </div>
          {alertas.length ? (
            <ul className="divide-y divide-grade">
              {alertas.slice(0, 4).map((a) => (
                <li key={a.live.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5 text-sm">
                  <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${COR_PRIORIDADE[a.prioridade]}`}>{a.prioridade}</span>
                  <Link href={`/agenda/${encodeURIComponent(a.live.id)}`} className="font-medium text-online hover:underline">{marca(a.live)}</Link>
                  <span className="num text-tinta-2">{br(a.live.data).slice(0, 5)} {a.live.inicio} · em {horasRestantes(a.horas)}</span>
                  <span className="text-tinta-2">{a.pendencias.join(" · ")}</span>
                  <span className="text-xs text-tinta-3">{est(a.live.estudioId)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-tinta-2">Nenhuma live nas próximas 72 h com equipe a definir.</p>}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold text-online">Lives do período</h2>
        {lives.length ? (
          <div className="overflow-x-auto rounded-2xl border border-borda bg-superficie">
            <table className="w-full min-w-[820px] text-sm">
              <caption className="sr-only">Lives do período</caption>
              <thead className="border-b border-borda text-left text-xs text-tinta-3">
                <tr>{["Live", "Quando", "Estúdio", "Live seller", "Account manager", "Status"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-grade">
                {lives.map((x) => (
                  <tr key={x.id} className="transition hover:bg-fundo">
                    <td className="px-4 py-2.5"><Link href={`/agenda/${encodeURIComponent(x.id)}`} className="font-medium text-online hover:underline">{marca(x)}</Link></td>
                    <td className="num px-4 py-2.5 whitespace-nowrap">{diaCurto(x.data)} {br(x.data).slice(0, 5)} {x.inicio}–{x.fim}</td>
                    <td className="px-4 py-2.5 text-tinta-2">{est(x.estudioId)}</td>
                    <td className="px-4 py-2.5 text-tinta-2">{x.liveSeller || "—"}</td>
                    <td className="px-4 py-2.5 text-tinta-2">{x.accountManager || marcas.find((m) => m.id === x.marcaId)?.accountManager || "—"}</td>
                    <td className="px-4 py-2.5"><span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${COR_STATUS[x.status]}`}>{x.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="rounded-2xl border border-borda bg-superficie p-6 text-sm text-tinta-2">Nenhuma live neste período.</div>}
      </section>
    </>
  );
}
