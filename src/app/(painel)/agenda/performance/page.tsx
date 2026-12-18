import { redirect } from "next/navigation";
import { CabecalhoPagina } from "@/components/ui";
import { pode } from "@/lib/auth/papeis";
import { hojeSP, lerPeriodo } from "@/lib/dados/agenda";
import { listarEstudios, listarMarcas, listarProfissionais } from "@/lib/dados/estudios";
import { LANCAMENTO_POSLIVE, lerPosLive } from "@/lib/dados/poslive";
import { performanceOperacional, REGRAS_PERFORMANCE } from "@/lib/dados/operacao";
import { Abas, Barra, horasDe, Numero } from "../cartoes";
import { acessoAgenda } from "../comum";
import { br } from "../visual";

export const metadata = { title: "Performance operacional · Vitrine Live" };

const ABAS = [["geral", "Visão geral"], ["equipe", "Equipe"], ["disciplina", "Disciplina"]] as const;
const FUNCOES = ["Account manager", "Responsável de operações", "Live seller", "Especialista", "Moderador", "Técnico de AV"];
const data = (v: string | undefined) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? "") ? v! : "");
const pct = (v: number | null) => (v === null ? "—" : `${v}%`);
const contagem = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(" · ") || "—";

export default async function PaginaPerformance({ searchParams }: { searchParams: Promise<{ de?: string; ate?: string; e?: string; m?: string; aba?: string; pr?: string; fn?: string }> }) {
  const { u } = await acessoAgenda();
  if (!pode(u.acessos, "usuarios:gerenciar")) redirect("/sem-acesso");
  const sp = await searchParams;
  const hoje = hojeSP();
  let de = data(sp.de) || hoje.slice(0, 8) + "01", ate = data(sp.ate) || hoje;
  if (de > ate) [de, ate] = [ate, de];
  const aba = ABAS.some(([k]) => k === sp.aba) ? sp.aba! : "geral";
  const [estudios, marcas, profissionais, { itens }, { feedbacks, ocorrencias }] = await Promise.all([
    listarEstudios(), listarMarcas(), listarProfissionais(), lerPeriodo(de, ate), lerPosLive(de, ate),
  ]);
  const r = performanceOperacional({ itens, feedbacks, ocorrencias, profissionais, marcas, de, ate, estudioId: sp.e || undefined, marcaId: sp.m || undefined });
  const i = r.indicadores, d = r.disciplina;
  const equipe = r.profissionais.filter((p) => (!sp.pr || p.id === sp.pr) && (!sp.fn || p.funcoes[sp.fn]));
  const filtros = { de, ate, e: sp.e, m: sp.m, pr: sp.pr, fn: sp.fn };
  const link = (q: Record<string, string | undefined>) => "/agenda/performance?" + new URLSearchParams(Object.entries({ ...filtros, aba, ...q }).filter(([, v]) => v) as [string, string][]);
  const sel = "rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-tinta";

  return (
    <>
      <CabecalhoPagina exportar={false} titulo="Performance operacional" subtitulo="Pontualidade, horas de transmissão, equipe e prazo do feedback das lives realizadas." />
      <form className="mb-5 flex flex-wrap items-end gap-2" action="/agenda/performance">
        <input type="hidden" name="aba" value={aba} />
        <label className="text-xs text-tinta-3">De<input type="date" name="de" defaultValue={de} className={sel + " mt-1 block"} /></label>
        <label className="text-xs text-tinta-3">Até<input type="date" name="ate" defaultValue={ate} className={sel + " mt-1 block"} /></label>
        <label className="text-xs text-tinta-3">Estúdio
          <select name="e" defaultValue={sp.e ?? ""} className={sel + " mt-1 block"}>
            <option value="">Todos</option>
            {estudios.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </label>
        <label className="text-xs text-tinta-3">Marca
          <select name="m" defaultValue={sp.m ?? ""} className={sel + " mt-1 block"}>
            <option value="">Todas</option>
            {marcas.filter((m) => m.ativo || m.id === sp.m).sort((a, b) => a.nome.localeCompare(b.nome)).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </label>
        {aba === "equipe" && <>
          <label className="text-xs text-tinta-3">Profissional
            <select name="pr" defaultValue={sp.pr ?? ""} className={sel + " mt-1 block"}>
              <option value="">Todos</option>
              {profissionais.filter((p) => p.ativo || p.id === sp.pr).sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </label>
          <label className="text-xs text-tinta-3">Função
            <select name="fn" defaultValue={sp.fn ?? ""} className={sel + " mt-1 block"}>
              <option value="">Todas</option>
              {FUNCOES.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
        </>}
        <button className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm font-medium text-tinta hover:bg-fundo">Filtrar</button>
      </form>
      <Abas atual={aba} itens={ABAS.map(([k, nome]) => ({ chave: k, nome, href: link({ aba: k }) }))} />

      {aba === "geral" && <>
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Numero rotulo="Lives realizadas" valor={String(i.livesRealizadas)} detalhe={`${br(de)} a ${br(ate)}`} />
          <Numero rotulo="Horas planejadas" valor={horasDe(i.minutosPlanejados)} />
          <Numero rotulo="Horas efetivas" valor={horasDe(i.minutosEfetivos)} detalhe={`${i.livesComHorarioReal} live(s) com horário real`} />
          <Numero rotulo="Pontualidade" valor={pct(i.pontualidade)} detalhe={i.mediaMinutosAtraso === null ? "Sem horário real" : `Atraso médio ${i.mediaMinutosAtraso} min`} />
          <Numero rotulo="Ocorrências registradas" valor={String(i.ocorrencias)} detalhe={`${i.minutosPerdidos} min perdidos`} />
          <Numero rotulo="Cobertura de equipe" valor={pct(i.coberturaEquipe)} detalhe="Lives com equipe identificada" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-borda bg-superficie p-5">
            <h2 className="mb-1 text-lg font-semibold text-online">Pontualidade do início</h2>
            <p className="mb-2 text-xs text-tinta-3">Início real (do feedback) comparado ao horário da agenda, nas {i.livesComPontualidadeAvaliada} live(s) com feedback concluído e horário real.</p>
            <ul className="divide-y divide-grade">
              {([["Pontual", `até ${REGRAS_PERFORMANCE.pontualMin} min`, i.livesSemAtraso], ["Atraso leve", `até ${REGRAS_PERFORMANCE.atrasoLeveMin} min, conta como pontual`, i.livesComAtrasoLeve], ["Atraso", `mais de ${REGRAS_PERFORMANCE.atrasoLeveMin} min`, i.livesComAtraso]] as const).map(([nome, det, n]) => (
                <Barra key={nome} rotulo={nome} valor={String(n)} detalhe={det} pct={i.livesComPontualidadeAvaliada ? (100 * n) / i.livesComPontualidadeAvaliada : 0} />
              ))}
            </ul>
          </section>
          <section className="rounded-2xl border border-borda bg-superficie p-5">
            <h2 className="mb-2 text-lg font-semibold text-online">Cobertura dos registros</h2>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {([["Feedbacks concluídos", `${i.feedbacksConcluidos} (${pct(i.taxaFeedback)})`], ["Feedbacks pendentes", `${i.feedbacksPendentes}${i.feedbacksAtrasados ? ` · ${i.feedbacksAtrasados} fora do prazo` : ""}`],
                ["Equipe completa", String(i.livesComEquipeCompleta)], ["Minutos perdidos", String(i.minutosPerdidos)]] as const).map(([k, v]) => (
                <div key={k} className="rounded-lg bg-fundo px-3 py-2"><dt className="text-xs text-tinta-3">{k}</dt><dd className="num text-lg font-semibold text-tinta">{v}</dd></div>
              ))}
            </dl>
          </section>
        </div>
      </>}

      {aba === "equipe" && <>
        {equipe.length ? (
          <div className="overflow-x-auto rounded-2xl border border-borda bg-superficie">
            <table className="w-full min-w-[980px] text-sm">
              <caption className="sr-only">Participação de cada profissional nas lives realizadas</caption>
              <thead className="border-b border-borda text-left text-xs text-tinta-3">
                <tr>{["Profissional", "Lives", "Horas efetivas", "Funções", "Pontualidade", "Substituições", "Avaliação como live seller", "Qualidade técnica", "Feedback no prazo"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-grade">
                {equipe.map((p) => (
                  <tr key={p.id} className="transition hover:bg-fundo">
                    <td className="px-4 py-2.5 font-medium text-tinta">{p.nome}</td>
                    <td className="num px-4 py-2.5">{p.lives}<span className="ml-1 text-xs text-tinta-3">de {p.livesPlanejadas} na agenda</span></td>
                    <td className="num px-4 py-2.5">{horasDe(p.minutos)}</td>
                    <td className="px-4 py-2.5 text-tinta-2">{contagem(p.funcoes)}</td>
                    <td className="num px-4 py-2.5 text-tinta-2">{pct(p.taxaPontualidade)}</td>
                    <td className="num px-4 py-2.5 text-tinta-2">{p.substituicoesEntrada || p.substituicoesSaida ? `entrou ${p.substituicoesEntrada} · saiu ${p.substituicoesSaida}` : "—"}</td>
                    <td className="px-4 py-2.5 text-tinta-2">{contagem(p.avaliacaoLiveSeller)}</td>
                    <td className="px-4 py-2.5 text-tinta-2">{contagem(p.qualidadeTecnica)}</td>
                    <td className="num px-4 py-2.5 text-tinta-2">{pct(p.taxaCumprimento)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="rounded-2xl border border-borda bg-superficie p-6 text-sm text-tinta-2">Nenhum profissional identificado nesta seleção. A equipe vem do feedback concluído de cada live (nome igual ao do cadastro da equipe).</div>}
        <p className="mt-4 text-xs text-tinta-3">Horas de transmissão não equivalem à jornada de trabalho: não incluem montagem, preparação nem desmontagem. A participação conta só lives com feedback concluído; “de N na agenda” é quantas vezes a pessoa estava prevista na live. Substituição: estava prevista numa função e outra pessoa assumiu (ou o contrário).</p>
      </>}

      {aba === "disciplina" && <>
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Numero rotulo="Cumprimento do prazo" valor={pct(d.taxaCumprimento)} detalhe={`Feedback em até ${REGRAS_PERFORMANCE.prazoFeedbackH} h`} />
          <Numero rotulo="Feedbacks obrigatórios" valor={String(d.totalObrigatorio)} detalhe={`Lives desde ${br(REGRAS_PERFORMANCE.inicioDisciplina)}`} />
          <Numero rotulo="Entregues no prazo" valor={String(d.entregueNoPrazo)} />
          <Numero rotulo="Entregues com atraso" valor={String(d.entregueComAtraso)} alerta={d.entregueComAtraso > 0} />
          <Numero rotulo="Pendentes no prazo" valor={String(d.pendenteNoPrazo)} />
          <Numero rotulo="Pendentes em atraso" valor={String(d.pendenteEmAtraso)} alerta={d.pendenteEmAtraso > 0} />
        </div>
        <section className="rounded-2xl border border-borda bg-superficie p-5 text-sm text-tinta-2">
          <h2 className="mb-2 text-lg font-semibold text-online">Como é calculado</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>O prazo do feedback é de {REGRAS_PERFORMANCE.prazoFeedbackH} h depois do fim da live na agenda; a entrega é a primeira vez que o feedback foi concluído.</li>
            <li>Cumprimento = entregues no prazo ÷ (no prazo + com atraso + pendentes em atraso). Pendentes ainda dentro do prazo não entram na conta.</li>
            <li>A cobrança vale para lives a partir de {br(REGRAS_PERFORMANCE.inicioDisciplina)}. {d.historico > 0 && `${d.historico} live(s) anteriores ficam como histórico e não entram no cálculo.`}{d.semDados > 0 && ` ${d.semDados} live(s) sem horário ou data de conclusão ficaram de fora.`}</li>
            <li>Na aba Equipe, o feedback no prazo é atribuído ao responsável de operações (o informado no feedback, ou o previsto na live).</li>
          </ul>
        </section>
      </>}

      <p className="mt-4 text-xs text-tinta-3">
        Só lives realizadas do período.{i.livesAntesDoPosLive > 0 && ` ${i.livesAntesDoPosLive} live(s) são de antes de ${br(LANCAMENTO_POSLIVE)}, quando o pós-live começou na plataforma: não têm feedback e não contam como atrasadas.`}{i.registrosTesteExcluidos > 0 ? `${i.registrosTesteExcluidos} registro(s) de teste ou homologação excluído(s).` : "Nenhum registro de teste no período."} Cada live tem um único feedback, então não há feedback duplicado.
      </p>
    </>
  );
}
