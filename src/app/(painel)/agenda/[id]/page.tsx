import Link from "next/link";
import { notFound } from "next/navigation";
import { Aviso, CabecalhoPagina, Cartao } from "@/components/ui";
import { ABERTOS, instante, NOME_TIPO, obterItem, REGRAS } from "@/lib/dados/agenda";
import { listarEstudios, listarMarcas } from "@/lib/dados/estudios";
import { ListaHistorico } from "../../usuarios/historico";
import { acessoSolicitacoes } from "../comum";
import { ABERTAS, listarSolicitacoes, NOME_TIPO_SOL } from "@/lib/dados/solicitacoes";
import { FormMudanca } from "../solicitacoes/formularios";
import { opcoesLive } from "../dados-tela";
import { CancelarLive, EditorLive, MarcarRealizada } from "../editor";
import { br, COR_ESTADO, COR_POS, COR_STATUS, diaLongo } from "../visual";
import { conciliar, contasPorMarca, livesTikTok, NOME_ESTADO, sobreposicao } from "@/lib/dados/conciliacao";
import { somarDias } from "@/lib/dados/agenda";
import { fmt } from "@/lib/formato";
import { VinculoTikTok } from "../vinculo";
import { pode } from "@/lib/auth/papeis";
import { comentariosDa, fimDaLive, inicioAlertas, obterFeedback, PRAZO_COMENTARIO_MIN, situacao } from "@/lib/dados/poslive";
import { Comentarios } from "../poslive/formularios";

export const metadata = { title: "Live · Vitrine Live" };

export default async function PaginaLive({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ criada?: string }> }) {
  const acesso = await acessoSolicitacoes();
  const lido = await obterItem(decodeURIComponent((await params).id));
  if (!lido) notFound();
  const { item: x, historico } = lido;
  const [estudios, marcas] = await Promise.all([listarEstudios(), listarMarcas()]);
  const estudio = estudios.find((e) => e.id === x.estudioId);
  const marca = marcas.find((m) => m.id === x.marcaId);
  const nome = marca?.nome || x.descricao || (x.tipo === "SLOT" ? "Slot disponível" : "Sem marca");
  const aberta = ABERTOS.includes(x.status) && x.tipo !== "SLOT";
  const inicio = instante(x.data, x.inicio);
  const agora = Date.now();
  const podeEditar = aberta && acesso.editarEm(x.estudioId);
  const podeCancelar = aberta && inicio > agora && acesso.cancelarEm(x.estudioId);
  const podeRealizar = aberta && x.tipo === "LIVE" && inicio <= agora && acesso.realizarEm(x.estudioId);
  // Live no TikTok (fase 3): a ligação do dia (cada live do TikTok vai para uma só live da agenda) e as lives das contas da marca.
  const tk = x.tipo === "LIVE" && x.status !== "Cancelada" ? await (async () => {
    const [{ linhas }, { contas }] = await Promise.all([conciliar(x.data, x.data), contasPorMarca()]);
    const cs = contas.get(x.marcaId) ?? [];
    const cand = cs.length ? (await livesTikTok(x.data, somarDias(x.data, 1), cs)).filter((l) => l.data === x.data || sobreposicao(x, l) > 0) : [];
    return { c: linhas.find((l) => l.item.id === x.id) ?? null, cand, cs };
  })() : null;
  const podeLigar = acesso.editarEm(x.estudioId) || acesso.realizarEm(x.estudioId);
  const dur = (s: number) => `${Math.floor(s / 3600)}h${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`;
  const pedidoAberto = (await listarSolicitacoes()).find((s) => s.liveId === x.id && ABERTAS.includes(s.status));
  const pedirAlteracao = aberta && x.tipo === "LIVE" && !podeEditar && acesso.sol.alteracao;
  const pedirCancelamento = aberta && x.tipo === "LIVE" && !podeCancelar && acesso.sol.cancelamento;
  const comPrazo = inicio - agora > REGRAS.antecedenciaH * 3_600_000;
  // Pós-live e comentários (fase 5).
  const pa = acesso.u.acessos;
  const verPos = x.tipo === "LIVE" && (pode(pa, "feedback:ver") || pode(pa, "feedback:preencher", x.estudioId) || pode(pa, "feedback:editar", x.estudioId))
    && (x.status === "Cancelada" || fimDaLive(x) <= agora);
  const fb = verPos ? await obterFeedback(x.id) : null;
  const sitPos = verPos ? situacao(x, fb ?? undefined, agora, inicioAlertas(acesso.u)) : null;
  const comentarios = x.tipo === "SLOT" ? [] : await comentariosDa(x.id);
  const quandoC = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "");
  const op = await opcoesLive((e) => acesso.editarEm(e.id), { estudioId: x.estudioId, marcaId: x.marcaId });

  return (
    <div className="mx-auto max-w-[1100px] space-y-5">
      <div>
        <Link href={`/agenda?v=dia&d=${x.data}`} className="text-sm text-tinta-2 hover:text-online">← Agenda de {br(x.data)}</Link>
        <CabecalhoPagina exportar={false} titulo={nome}
          subtitulo={`${NOME_TIPO[x.tipo]} · ${diaLongo(x.data)}, ${x.inicio}–${x.fim} · ${estudio?.nome ?? "estúdio removido"}`}
          direita={<span className={`rounded-md px-3 py-1.5 text-sm font-semibold ${COR_STATUS[x.status]}`}>{x.status}</span>} />
      </div>
      {(await searchParams).criada && <Aviso>Live cadastrada. Ela já aparece na agenda.</Aviso>}
      {x.status === "Cancelada" && x.motivoCancelamento && <Aviso>Cancelada. Motivo: {x.motivoCancelamento}</Aviso>}
      {x.tipo === "SLOT" && <Aviso>Este é um horário oferecido às marcas ({x.status.toLowerCase()}), não uma live marcada.</Aviso>}
      {x.tipo === "SLOT" || !aberta ? (
        <Cartao titulo="Dados">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {[["Plataformas", x.plataformas.join(", ")], ["Account manager", x.accountManager], ["Live seller", x.liveSeller], ["Especialista", x.especialista], ["Moderador", x.moderador], ["Técnico de AV", x.tecnicoAV], ["Equipe na planilha de origem", x.equipeOriginal], ["Observações", x.observacoes]]
              .filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-xs text-tinta-3">{k}</dt><dd className="text-tinta">{v}</dd></div>)}
          </dl>
          {podeRealizar && <div className="mt-4"><MarcarRealizada id={x.id} /></div>}
        </Cartao>
      ) : (
        <EditorLive pode={podeEditar} op={op} equipeOriginal={x.equipeOriginal}
          l={{ id: x.id, versao: x.atualizadoEm?.toISOString() ?? "", tipo: x.tipo === "COMPROMISSO" ? "COMPROMISSO" : "LIVE", estudioId: x.estudioId, data: x.data, inicio: x.inicio, fim: x.fim,
            marcaId: x.marcaId, descricao: x.descricao, plataformas: x.plataformas, status: x.status, accountManager: x.accountManager, observacoes: x.observacoes,
            liveSeller: x.liveSeller, especialista: x.especialista, moderador: x.moderador, tecnicoAV: x.tecnicoAV }} />
      )}
      {aberta && (podeCancelar || podeRealizar) && (
        <Cartao titulo="Ações">
          <div className="flex flex-wrap items-start gap-3">
            {podeRealizar && <MarcarRealizada id={x.id} />}
            {podeCancelar && <CancelarLive id={x.id} versao={x.atualizadoEm?.toISOString() ?? ""} foraDaRegra={inicio - agora < REGRAS.antecedenciaH * 3_600_000} />}
          </div>
        </Cartao>
      )}
      {(pedidoAberto || pedirAlteracao || pedirCancelamento) && (
        <Cartao titulo="Solicitações" subtitulo={pedidoAberto ? undefined : "Você não muda esta live direto: peça a quem gerencia a agenda."}>
          {pedidoAberto ? (
            <p className="text-sm text-tinta-2">
              Há um pedido de {NOME_TIPO_SOL[pedidoAberto.tipo].toLowerCase()} em aberto ({pedidoAberto.status.toLowerCase()}, por {pedidoAberto.solicitanteNome || pedidoAberto.solicitante}).{" "}
              {(acesso.sol.aprovar || pedidoAberto.solicitante.toLowerCase() === acesso.u.email.toLowerCase()) && <Link href={`/agenda/solicitacoes/${pedidoAberto.id}`} className="font-medium text-online hover:underline">Abrir o pedido</Link>}
            </p>
          ) : comPrazo ? (
            <FormMudanca liveId={x.id} versao={x.atualizadoEm?.toISOString() ?? ""} alterar={pedirAlteracao} cancelar={pedirCancelamento}
              estudios={estudios.filter((e) => e.ativo && (e.categoria !== "EXTERNO" || e.id === x.estudioId)).map((e) => ({ id: e.id, nome: e.nome }))}
              atual={{ estudioId: x.estudioId, data: x.data, inicio: x.inicio, fim: x.fim }} />
          ) : <p className="text-sm text-tinta-2">Faltam menos de {REGRAS.antecedenciaH} h para a live: fale direto com quem gerencia o estúdio.</p>}
        </Cartao>
      )}
      {tk && (
        <Cartao titulo="Live no TikTok" acao={tk.c && <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${COR_ESTADO[tk.c.estado]}`}>{NOME_ESTADO[tk.c.estado]}{tk.c.manual ? " · à mão" : ""}</span>}
          subtitulo={tk.cs.length ? `Contas da marca: ${tk.cs.map((c) => "@" + c).join(", ")}` : "A marca ainda não está ligada a um grupo do Cadastro de contas (Estúdios e equipe › Marcas)."}>
          {tk.c?.lives.length ? (
            <ul className="divide-y divide-grade">
              {tk.c.lives.map((l) => (
                <li key={l.room_id} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-2.5 text-sm">
                  <span className="font-medium text-tinta">@{l.creator}</span>
                  <span className="num text-tinta-2">{l.data !== x.data ? br(l.data).slice(0, 5) + " " : ""}{l.inicio} · {dur(l.duracao_s)}</span>
                  {acesso.u.verValores && <span className="num text-tinta">GMV {fmt(l.gmv, "brl")} · {fmt(l.itens, "int")} itens</span>}
                  <span className="num text-tinta-2">{fmt(l.espectadores, "int")} espectadores</span>
                  <span className="num text-xs text-tinta-3">ID {l.room_id}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-tinta-2">{tk.c?.estado === "aguardando" ? "Os dados do TikTok deste dia ainda não chegaram." : tk.c?.estado === "confirmada_sem_live" ? "Confirmado: não houve live no TikTok." : tk.cs.length ? "Nenhuma live das contas da marca no horário." : ""}</p>}
          {podeLigar && tk.cs.length > 0 && <div className="mt-4"><VinculoTikTok id={x.id} manual={x.vinculo === "manual"} marcadas={tk.c?.lives.map((l) => l.room_id) ?? []}
            candidatas={tk.cand.map((l) => ({ room_id: l.room_id, creator: l.creator, nome: l.nome, data: l.data, inicio: l.inicio, duracao: dur(l.duracao_s), gmv: acesso.u.verValores ? fmt(l.gmv, "brl") : null, sobrepoe: sobreposicao(x, l) > 0 }))} /></div>}
        </Cartao>
      )}
      {sitPos && (
        <Cartao titulo="Pós-live" acao={<span className={`rounded-md px-2.5 py-1 text-xs font-medium ${COR_POS[sitPos.s]}`}>{sitPos.s}</span>}>
          <p className="text-sm text-tinta-2">
            {sitPos.atrasado ? <span className="font-semibold text-critico">⚠ Feedback atrasado. </span> : null}
            {x.status === "Cancelada" ? "Live cancelada: registre as ocorrências, se houver." : sitPos.s === "Concluído" ? "Feedback concluído." : sitPos.s === "Falta registrar a realização" ? "Marque a live como realizada para liberar o feedback." : "Feedback e ocorrências da live."}{" "}
            <Link href={`/agenda/poslive/${encodeURIComponent(x.id)}`} className="font-medium text-online hover:underline">Abrir o pós-live</Link>
          </p>
        </Cartao>
      )}
      {x.tipo !== "SLOT" && (
        <Cartao titulo="Comentários" subtitulo={`Recados da equipe sobre esta live. Quem escreve pode editar ou excluir nos primeiros ${PRAZO_COMENTARIO_MIN} minutos.`}>
          <Comentarios liveId={x.id} podeComentar={pode(pa, "comentar")} moderar={pode(pa, "usuarios:gerenciar")}
            itens={comentarios.map((c) => ({ id: c.id, autorNome: c.autorNome || c.autor, texto: c.texto, quando: quandoC(c.criadoEm),
              editado: !!c.atualizadoEm && !!c.criadoEm && c.atualizadoEm.getTime() - c.criadoEm.getTime() > 1000,
              restanteS: c.autor.toLowerCase() === acesso.u.email.toLowerCase() && c.criadoEm ? Math.max(0, Math.floor((c.criadoEm.getTime() + PRAZO_COMENTARIO_MIN * 60_000 - agora) / 1000)) : 0 }))} />
        </Cartao>
      )}
      <Cartao titulo="Histórico"><ListaHistorico itens={historico} /></Cartao>
    </div>
  );
}
