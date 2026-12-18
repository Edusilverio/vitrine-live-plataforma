import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Aviso, CabecalhoPagina, Cartao } from "@/components/ui";
import { pode } from "@/lib/auth/papeis";
import { listarUsuarios } from "@/lib/auth/usuarios";
import { ABERTOS, obterItem } from "@/lib/dados/agenda";
import { listarEstudios, listarMarcas, listarProfissionais } from "@/lib/dados/estudios";
import { EQUIPE_REAL, fimDaLive, inicioAlertas, obterFeedback, ocorrenciasDa, prazoPendencia, situacao, tiposAtivos } from "@/lib/dados/poslive";
import { ListaHistorico } from "../../../usuarios/historico";
import { acessoPosLive } from "../../comum";
import { MarcarRealizada } from "../../editor";
import { br, COR_POS, COR_STATUS, diaLongo } from "../../visual";
import { CartaoOcorrencia, FormFeedback, NovaOcorrencia } from "../formularios";

export const metadata = { title: "Pós-live · Vitrine Live" };

const fmtPrazo = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 16).replace(/(\d{4})-(\d{2})-(\d{2})T(.*)/, "$3/$2 às $4");

export default async function PaginaPosLiveDetalhe({ params }: { params: Promise<{ id: string }> }) {
  const acesso = await acessoPosLive();
  const { u, pos } = acesso;
  const lido = await obterItem(decodeURIComponent((await params).id));
  if (!lido || lido.item.tipo !== "LIVE") notFound();
  const x = lido.item;
  if (!pos.verEm(x.estudioId)) redirect("/sem-acesso");
  const [estudios, marcas, profissionais, usuarios, f, ocs] = await Promise.all([listarEstudios(), listarMarcas(), listarProfissionais(), listarUsuarios(), obterFeedback(x.id), ocorrenciasDa(x.id)]);
  const tipos = await tiposAtivos();
  const nome = marcas.find((m) => m.id === x.marcaId)?.nome || x.descricao || "Live";
  const estudio = estudios.find((e) => e.id === x.estudioId)?.nome ?? "estúdio removido";
  const agora = Date.now();
  const sit = situacao(x, f ?? undefined, agora, inicioAlertas(u));
  const terminou = fimDaLive(x) <= agora;
  const preencher = pos.preencherEm(x.estudioId), editar = pos.editarEm(x.estudioId);
  // Feedback já salvo (rascunho ou concluído) só muda com "Editar feedback".
  const podeFeedback = f ? editar : preencher || editar;
  const podeOcorrencia = (preencher || editar) && (terminou || x.status === "Cancelada");
  const realizar = ABERTOS.includes(x.status) && terminou && acesso.realizarEm(x.estudioId);

  // Sugestões da equipe: profissionais ativos do estúdio com a função; valor inicial = o feedback ou a equipe planejada.
  const equipe = EQUIPE_REAL.map(([campo, nomeFn, funcao, planejado]) => ({
    campo, nome: nomeFn,
    valor: f ? f[campo] : planejado ? x[planejado] : "",
    sugestoes: profissionais.filter((p) => p.ativo && p.funcoes.includes(funcao) && (p.estudios.includes("TODOS") || p.estudios.includes(x.estudioId))).map((p) => p.nome),
  }));
  const valores = f ? (Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v === "string")) as Record<string, string>) : {};
  const responsaveis = usuarios.filter((z) => z.ativo && pode(z.acessos, "agenda:ver")).map((z) => ({ email: z.email, nome: z.nome || z.email })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const tela = (o: (typeof ocs)[number]) => ({
    id: o.id, versao: o.atualizadoEm?.toISOString() ?? "", categoria: o.categoria, tipo: o.tipo, impacto: o.impacto, minutosPerdidos: o.minutosPerdidos,
    descricao: o.descricao, acaoRealizada: o.acaoRealizada, situacao: o.situacao, acaoPendente: o.acaoPendente, responsavel: o.responsavel, prazo: o.prazo,
  });

  return (
    <div className="mx-auto max-w-[1100px] space-y-5">
      <div>
        <Link href={`/agenda/poslive?m=${x.data.slice(0, 7)}`} className="text-sm text-tinta-2 hover:text-online">← Pós-live de {br(x.data).slice(3)}</Link>
        <CabecalhoPagina exportar={false} titulo={nome}
          subtitulo={`${diaLongo(x.data)}, ${x.inicio}–${x.fim} · ${estudio}`}
          direita={<div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-md px-3 py-1.5 text-sm font-semibold ${COR_STATUS[x.status]}`}>{x.status}</span>
            {sit.s !== "Não se aplica" && <span className={`rounded-md px-3 py-1.5 text-sm font-semibold ${COR_POS[sit.s]}`}>{sit.s}</span>}
          </div>} />
        <Link href={`/agenda/${encodeURIComponent(x.id)}`} className="text-sm font-medium text-online hover:underline">Abrir a ficha da live (dados, equipe, TikTok e comentários)</Link>
      </div>

      {sit.atrasado && <Aviso tom="alerta">Feedback atrasado: o prazo venceu em {fmtPrazo(sit.prazo)}.</Aviso>}
      {x.status === "Realizada" && !sit.atrasado && sit.s !== "Concluído" && <Aviso>Prazo do feedback: {fmtPrazo(sit.prazo)}.</Aviso>}
      {x.status === "Cancelada" && <Aviso>Live cancelada{x.motivoCancelamento ? ` (motivo: ${x.motivoCancelamento})` : ""}: não tem feedback, mas dá para registrar ocorrências.</Aviso>}
      {ABERTOS.includes(x.status) && (
        <Cartao titulo="Realização" subtitulo={terminou ? "O feedback é preenchido depois que a live é marcada como realizada." : "A live ainda não terminou."}>
          {realizar ? <MarcarRealizada id={x.id} /> : <p className="text-sm text-tinta-2">{terminou ? "Peça a quem opera o estúdio para marcar a live como realizada." : `Termina às ${x.fim}.`}</p>}
        </Cartao>
      )}

      {x.status === "Realizada" && (
        <section aria-label="Feedback">
          {!podeFeedback && !f && <Aviso>Ainda sem feedback.</Aviso>}
          {(podeFeedback || f) && (
            <FormFeedback liveId={x.id} versao={f?.atualizadoEm?.toISOString() ?? ""} status={f?.status ?? ""} v={valores} equipe={equipe} pode={podeFeedback}
              previsto={{ inicio: x.inicio, fim: x.fim }} />
          )}
        </section>
      )}

      {(terminou || x.status === "Cancelada") && (
        <Cartao titulo="Ocorrências" subtitulo="Problemas técnicos, operacionais, comerciais, da plataforma, do cliente ou da equipe, com o que ficou pendente.">
          <div className="space-y-3">
            {ocs.map((o) => {
              const vencida = o.situacao !== "Resolvido" && o.prazo && prazoPendencia(o.prazo) <= agora;
              return (
                <CartaoOcorrencia key={o.id} liveId={x.id} oc={tela(o)} tipos={tipos} usuarios={responsaveis}
                  pode={editar || o.responsavel.toLowerCase() === u.email.toLowerCase()}
                  resumo={<>
                    <p className="text-sm font-semibold text-tinta">{o.categoria} / {o.tipo} <span className="font-normal text-tinta-2">· {o.impacto}{o.minutosPerdidos ? ` · ${o.minutosPerdidos} min perdidos` : ""}</span></p>
                    <p className="mt-1 text-sm whitespace-pre-line text-tinta">{o.descricao}</p>
                    <p className="mt-1 text-sm whitespace-pre-line text-tinta-2"><span className="font-medium">Tratamento:</span> {o.acaoRealizada}</p>
                    <p className="mt-1.5 text-xs">
                      <span className={o.situacao === "Resolvido" ? "font-medium text-bom" : "font-medium text-[#6b4a00] dark:text-amarelo-friend"}>{o.situacao}</span>
                      {o.situacao !== "Resolvido" && <> · {o.acaoPendente} · {o.responsavelNome || o.responsavel} · <span className={vencida ? "font-semibold text-critico" : ""}>{vencida && "⚠ Vencida · "}prazo {br(o.prazo)}</span></>}
                    </p>
                  </>} />
              );
            })}
            {!ocs.length && <p className="text-sm text-tinta-3">Nenhuma ocorrência registrada.</p>}
            {podeOcorrencia && <NovaOcorrencia liveId={x.id} tipos={tipos} usuarios={responsaveis} />}
          </div>
        </Cartao>
      )}

      {f && <Cartao titulo="Histórico do feedback"><ListaHistorico itens={f.historico} /></Cartao>}
    </div>
  );
}
