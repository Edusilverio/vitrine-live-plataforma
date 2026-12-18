"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";
import type { Usuario } from "@/lib/auth/usuarios";
import { listarEstudios, listarMarcas, type Estudio } from "@/lib/dados/estudios";
import { ABERTOS, gravarItem, instante, lerPeriodo, obterItem, PLATAFORMAS, validarHorario, type ItemAgenda } from "@/lib/dados/agenda";
import { br, calcularPrazo, gravarSolicitacao, listarSolicitacoes, NOME_TIPO_SOL, ABERTAS, obterSolicitacao, type Solicitacao } from "@/lib/dados/solicitacoes";
import { avisarEquipe, emailsCom, notificar } from "@/lib/dados/notificacoes";

export type Estado = { erro?: string; ok?: string };

async function usuario() {
  const u = await usuarioAtual();
  if (!u || u.trocarSenha) redirect("/login");
  return u;
}
const texto = (f: FormData, k: string, max = 160) => String(f.get(k) ?? "").trim().slice(0, max);
const versaoLive = (x: ItemAgenda) => x.atualizadoEm?.toISOString() ?? "";
const link = (id: string) => `/agenda/solicitacoes/${encodeURIComponent(id)}`;
const fimAcao = () => revalidatePath("/agenda", "layout");
/** Pedidos valem para os estúdios da agência e dos shoppings (externos são combinados direto com a operação). */
const solicitavel = (e: Estudio) => e.ativo && e.categoria !== "EXTERNO";
const fmtPrazo = (d: Date) => new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 16).replace(/(\d{4})-(\d{2})-(\d{2})T/, "$3/$2 ");
const SEM_TEMPO = "Faltam menos de 48 h para a live: não dá mais para pedir por solicitação. Fale direto com quem gerencia o estúdio.";

async function nomes() {
  const [estudios, marcas] = await Promise.all([listarEstudios(), listarMarcas()]);
  return { estudios, marcas, est: (id: string) => estudios.find((e) => e.id === id)?.nome ?? "estúdio", marca: (id: string) => marcas.find((m) => m.id === id)?.nome ?? "marca" };
}
const quando = (x: { data: string; inicio: string; fim: string }) => `${br(x.data)} ${x.inicio}–${x.fim}`;

/** Confere expediente, montagem, conflitos e pré-reservas (menos a do próprio pedido). */
async function conferir(estudio: Estudio, data: string, inicio: string, fim: string, original: ItemAgenda | null, ignorarReserva?: string) {
  const { itens, bloqueios, reservas } = await lerPeriodo(data, data);
  const v = validarHorario({ data, inicio, fim, estudio, original }, itens, bloqueios, Date.now(), reservas, ignorarReserva);
  return "erro" in v ? v.erro : null;
}

async function avisarAprovadores(s: { id: string; tipo: Solicitacao["tipo"] }, texto: string, por: string) {
  await notificar(await emailsCom("solicitacao:aprovar"), { titulo: `Solicitação: ${NOME_TIPO_SOL[s.tipo].toLowerCase()}`, texto, link: link(s.id) }, por);
}

// ---------- Pedir uma live nova ----------

export async function acaoSolicitarLive(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  if (!pode(u.acessos, "solicitacao:live")) return { erro: "Seu acesso não permite solicitar lives." };
  const n = await nomes();
  const estudio = n.estudios.find((e) => e.id === texto(f, "estudioId") && solicitavel(e));
  if (!estudio) return { erro: "Escolha um estúdio." };
  const marca = n.marcas.find((m) => m.id === texto(f, "marcaId") && m.ativo);
  if (!marca) return { erro: "Escolha a marca." };
  const data = texto(f, "data", 10), inicio = texto(f, "inicio", 5), fim = texto(f, "fim", 5);
  const plataformas = PLATAFORMAS.filter((p) => f.getAll("plataformas").includes(p));
  if (!plataformas.length) return { erro: "Marque ao menos uma plataforma." };
  const accountManager = texto(f, "accountManager", 150);
  if (!accountManager) return { erro: "Informe o account manager." };
  const erro = await conferir(estudio, data, inicio, fim, null);
  if (erro) return { erro };
  const vencimento = await calcularPrazo(instante(data, inicio));
  if (!vencimento) return { erro: SEM_TEMPO };
  const id = randomUUID();
  const desc = `${marca.nome} · ${quando({ data, inicio, fim })} · ${estudio.nome}`;
  try {
    await gravarSolicitacao(id, {
      tipo: "NOVA_LIVE", status: "Pendente", solicitante: u.email, solicitanteNome: u.nome, liveId: "", marcaId: marca.id, estudioId: estudio.id,
      data, inicio, fim, plataformas: [...plataformas], accountManager, observacoes: texto(f, "observacoes", 5000), justificativa: texto(f, "justificativa", 5000),
      anterior: "", versaoLive: "", contraproposta: "", responsavel: "", responsavelNome: "", motivoDecisao: "", vencimento, decididoEm: null,
    }, u.email, [`Pedido de nova live: ${desc}. Responder até ${fmtPrazo(vencimento)}`], true);
  } catch (e) {
    console.error("solicitar live", e);
    return { erro: "Não consegui gravar. Tente de novo em instantes." };
  }
  await avisarAprovadores({ id, tipo: "NOVA_LIVE" }, `${u.nome} pediu: ${desc}. Responder até ${fmtPrazo(vencimento)}.`, u.email);
  fimAcao();
  redirect(link(id) + "?criada=1");
}

// ---------- Pedir alteração ou cancelamento de uma live da agenda ----------

export async function acaoSolicitarMudanca(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  const tipo = texto(f, "tipo") === "CANCELAMENTO" ? "CANCELAMENTO" : "ALTERACAO";
  if (!pode(u.acessos, tipo === "ALTERACAO" ? "solicitacao:alteracao" : "solicitacao:cancelamento")) return { erro: `Seu acesso não permite pedir ${tipo === "ALTERACAO" ? "alteração" : "cancelamento"}.` };
  const lido = await obterItem(texto(f, "liveId", 80));
  if (!lido) return { erro: "Esta live não existe mais." };
  const l = lido.item;
  if (l.tipo !== "LIVE" || !ABERTOS.includes(l.status)) return { erro: `Live ${l.status.toLowerCase()}: não cabe pedido.` };
  if (texto(f, "versao") !== versaoLive(l)) return { erro: "A live mudou depois que você abriu a página. Recarregue e refaça o pedido." };
  if ((await listarSolicitacoes()).some((s) => s.liveId === l.id && ABERTAS.includes(s.status))) return { erro: "Já existe um pedido em aberto para esta live." };
  const justificativa = texto(f, "justificativa", 5000);
  if (justificativa.length < 5) return { erro: "Explique o motivo do pedido." };
  const n = await nomes();
  let novo = { estudioId: l.estudioId, data: l.data, inicio: l.inicio, fim: l.fim };
  if (tipo === "ALTERACAO") {
    const estudio = n.estudios.find((e) => e.id === texto(f, "estudioId") && (solicitavel(e) || e.id === l.estudioId));
    if (!estudio) return { erro: "Escolha o estúdio." };
    novo = { estudioId: estudio.id, data: texto(f, "data", 10), inicio: texto(f, "inicio", 5), fim: texto(f, "fim", 5) };
    if (novo.estudioId === l.estudioId && novo.data === l.data && novo.inicio === l.inicio && novo.fim === l.fim) return { erro: "O horário pedido é igual ao atual." };
    const erro = await conferir(estudio, novo.data, novo.inicio, novo.fim, l);
    if (erro) return { erro };
  }
  const vencimento = await calcularPrazo(Math.min(instante(l.data, l.inicio), instante(novo.data, novo.inicio)));
  if (!vencimento) return { erro: SEM_TEMPO };
  const id = randomUUID();
  const atual = `${n.marca(l.marcaId)} · ${quando(l)} · ${n.est(l.estudioId)}`;
  const desc = tipo === "ALTERACAO" ? `${atual} → ${quando(novo)} · ${n.est(novo.estudioId)}` : atual;
  try {
    await gravarSolicitacao(id, {
      tipo, status: "Pendente", solicitante: u.email, solicitanteNome: u.nome, liveId: l.id, marcaId: l.marcaId, ...novo,
      plataformas: l.plataformas, accountManager: l.accountManager, observacoes: "", justificativa,
      anterior: JSON.stringify({ estudioId: l.estudioId, data: l.data, inicio: l.inicio, fim: l.fim }), versaoLive: versaoLive(l),
      contraproposta: "", responsavel: "", responsavelNome: "", motivoDecisao: "", vencimento, decididoEm: null,
    }, u.email, [`Pedido de ${tipo === "ALTERACAO" ? "alteração" : "cancelamento"}: ${desc}. Motivo: ${justificativa}`], true);
  } catch (e) {
    console.error("solicitar mudança", e);
    return { erro: "Não consegui gravar. Tente de novo em instantes." };
  }
  await avisarAprovadores({ id, tipo }, `${u.nome} pediu: ${desc}. Responder até ${fmtPrazo(vencimento)}.`, u.email);
  fimAcao();
  redirect(link(id) + "?criada=1");
}

// ---------- Aplicar um pedido aprovado (ou uma contraproposta aceita) ----------

async function aplicar(s: Solicitacao, u: Usuario, motivo: string, aceite: boolean): Promise<Estado> {
  const n = await nomes();
  const estudio = n.estudios.find((e) => e.id === s.estudioId);
  if (!estudio) return { erro: "O estúdio do pedido não existe mais." };
  let liveId = s.liveId;
  const desc = `${n.marca(s.marcaId)} · ${quando(s)} · ${estudio.nome}`;
  if (s.tipo === "NOVA_LIVE") {
    const erro = await conferir(estudio, s.data, s.inicio, s.fim, null, s.id);
    if (erro) return { erro };
    liveId = `SOL-${s.id}`;
    if (await obterItem(liveId)) return { erro: "A live deste pedido já foi criada. Recarregue a página." };
    await gravarItem("agenda", liveId, {
      tipo: "LIVE", data: s.data, inicio: s.inicio, fim: s.fim, estudioId: s.estudioId, marcaId: s.marcaId, descricao: n.marca(s.marcaId),
      plataformas: s.plataformas, status: "Planejada", accountManager: s.accountManager, observacoes: s.observacoes,
      liveSeller: "", especialista: "", moderador: "", tecnicoAV: "", equipeOriginal: "", motivoCancelamento: "", origem: "solicitação", origemLinha: s.id, vinculo: "auto", roomIds: [],
    }, u.email, [`Live cadastrada pela solicitação de ${s.solicitanteNome || s.solicitante}: ${desc}`], true);
  } else {
    const lido = await obterItem(s.liveId);
    if (!lido) return { erro: "A live do pedido não existe mais." };
    const l = lido.item;
    if (!ABERTOS.includes(l.status)) return { erro: `A live está ${l.status.toLowerCase()}: recuse o pedido.` };
    if (versaoLive(l) !== s.versaoLive) return { erro: "A live mudou depois do pedido. Recuse e peça para refazer." };
    if (s.tipo === "ALTERACAO") {
      const erro = await conferir(estudio, s.data, s.inicio, s.fim, l, s.id);
      if (erro) return { erro };
      await gravarItem("agenda", l.id, { data: s.data, inicio: s.inicio, fim: s.fim, estudioId: s.estudioId }, u.email,
        [`Horário: ${quando(l)} · ${n.est(l.estudioId)} → ${quando(s)} · ${estudio.nome} (solicitação de ${s.solicitanteNome || s.solicitante})`], false);
    } else {
      if (instante(l.data, l.inicio) <= Date.now()) return { erro: "A live já começou: não dá mais para cancelar." };
      await gravarItem("agenda", l.id, { status: "Cancelada", motivoCancelamento: s.justificativa }, u.email,
        [`Cancelada pela solicitação de ${s.solicitanteNome || s.solicitante}. Motivo: ${s.justificativa}`], false);
    }
    await avisarEquipe({ antes: l, depois: { ...l, data: s.data, inicio: s.inicio, fim: s.fim, estudioId: s.estudioId, status: s.tipo === "CANCELAMENTO" ? "Cancelada" : l.status },
      id: l.id, quando: quando(s), nome: n.marca(l.marcaId), estudio: estudio.nome, por: u.email });
  }
  await gravarSolicitacao(s.id, {
    status: "Aprovada", liveId, motivoDecisao: motivo, decididoEm: new Date(), ...(aceite ? {} : { responsavel: u.email, responsavelNome: u.nome }),
  }, u.email, [aceite ? "Contraproposta aceita: pedido aprovado e aplicado na agenda" : `Aprovada${motivo ? `: ${motivo}` : ""}`], false);
  if (aceite) await notificar([s.responsavel], { titulo: "Contraproposta aceita", texto: `${s.solicitanteNome} aceitou: ${desc}.`, link: link(s.id) }, u.email);
  else await notificar([s.solicitante], { titulo: "Solicitação aprovada", texto: `${NOME_TIPO_SOL[s.tipo]}: ${desc}.${motivo ? ` ${motivo}` : ""}`, link: link(s.id) }, u.email);
  return { ok: "Pedido aprovado e aplicado na agenda." };
}

/** Pedido utilizável para decidir: existe, versão igual à da tela e ainda no prazo. */
async function pedido(f: FormData): Promise<Solicitacao | Estado> {
  const s = await obterSolicitacao(texto(f, "id", 80));
  if (!s) return { erro: "Esta solicitação não existe mais." };
  if (String(s.versao) !== texto(f, "versao")) return { erro: "A solicitação mudou depois que você abriu a página. Recarregue." };
  if (s.status === "Expirada" || !s.vencimento || s.vencimento.getTime() <= Date.now()) return { erro: "Esta solicitação expirou." };
  return s;
}
const ehErro = (x: Solicitacao | Estado): x is Estado => !("tipo" in x);

// ---------- Decidir (quem aprova) ----------

export async function acaoDecidir(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  if (!pode(u.acessos, "solicitacao:aprovar")) return { erro: "Seu acesso não permite decidir solicitações." };
  const s = await pedido(f);
  if (ehErro(s)) return s;
  if (s.status !== "Pendente" && s.status !== "Em negociação") return { erro: `Solicitação ${s.status.toLowerCase()}: não cabe decisão agora.` };
  const decisao = texto(f, "decisao"), motivo = texto(f, "motivo", 5000);
  let r: Estado;
  try {
    if (decisao === "APROVAR") r = await aplicar(s, u, motivo, false);
    else {
      if (motivo.length < 5) return { erro: "Explique o motivo da recusa." };
      await gravarSolicitacao(s.id, { status: "Recusada", motivoDecisao: motivo, decididoEm: new Date(), responsavel: u.email, responsavelNome: u.nome }, u.email, [`Recusada: ${motivo}`], false);
      await notificar([s.solicitante], { titulo: "Solicitação recusada", texto: `${NOME_TIPO_SOL[s.tipo]} de ${quando(s)}: ${motivo}`, link: link(s.id) }, u.email);
      r = { ok: "Pedido recusado." };
    }
  } catch (e) {
    console.error("decidir solicitação", e);
    return { erro: "Não consegui gravar. Confira a solicitação antes de repetir." };
  }
  fimAcao();
  return r;
}

// ---------- Propor outro horário (quem aprova) ----------

export async function acaoContrapropor(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  if (!pode(u.acessos, "solicitacao:aprovar") || !pode(u.acessos, "solicitacao:contrapropor")) return { erro: "Seu acesso não permite propor outro horário." };
  const s = await pedido(f);
  if (ehErro(s)) return s;
  if (s.tipo === "CANCELAMENTO") return { erro: "Pedido de cancelamento não tem contraproposta: aprove ou recuse." };
  if (s.status !== "Pendente" && s.status !== "Em negociação") return { erro: `Solicitação ${s.status.toLowerCase()}: não cabe contraproposta agora.` };
  const n = await nomes();
  const estudio = n.estudios.find((e) => e.id === texto(f, "estudioId") && solicitavel(e));
  if (!estudio) return { erro: "Escolha o estúdio." };
  const novo = { estudioId: estudio.id, data: texto(f, "data", 10), inicio: texto(f, "inicio", 5), fim: texto(f, "fim", 5) };
  const motivo = texto(f, "motivo", 5000);
  if (motivo.length < 5) return { erro: "Explique por que o horário pedido não serve." };
  if (novo.estudioId === s.estudioId && novo.data === s.data && novo.inicio === s.inicio && novo.fim === s.fim) return { erro: "A contraproposta é igual ao pedido." };
  const original = s.tipo === "ALTERACAO" ? (await obterItem(s.liveId))?.item ?? null : null;
  if (s.tipo === "ALTERACAO" && !original) return { erro: "A live do pedido não existe mais." };
  const erro = await conferir(estudio, novo.data, novo.inicio, novo.fim, original, s.id);
  if (erro) return { erro };
  const vencimento = await calcularPrazo(Math.min(instante(novo.data, novo.inicio), original ? instante(original.data, original.inicio) : Infinity));
  if (!vencimento) return { erro: SEM_TEMPO };
  const texto2 = `${quando(s)} · ${n.est(s.estudioId)} → ${quando(novo)} · ${estudio.nome}`;
  try {
    await gravarSolicitacao(s.id, { ...novo, status: "Contraproposta", contraproposta: `${texto2}. ${motivo}`, responsavel: u.email, responsavelNome: u.nome, vencimento },
      u.email, [`Contraproposta: ${texto2}. Motivo: ${motivo}. Responder até ${fmtPrazo(vencimento)}`], false);
  } catch (e) {
    console.error("contraproposta", e);
    return { erro: "Não consegui gravar. Tente de novo em instantes." };
  }
  await notificar([s.solicitante], { titulo: "Contraproposta de horário", texto: `${n.marca(s.marcaId)}: ${texto2}. ${motivo}. Responder até ${fmtPrazo(vencimento)}.`, link: link(s.id) }, u.email);
  fimAcao();
  return { ok: "Contraproposta enviada. O horário fica pré-reservado até a resposta." };
}

// ---------- Responder a contraproposta (quem pediu) ----------

export async function acaoResponder(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  const s = await pedido(f);
  if (ehErro(s)) return s;
  if (s.solicitante.toLowerCase() !== u.email.toLowerCase()) return { erro: "Só quem fez o pedido responde à contraproposta." };
  if (s.status !== "Contraproposta") return { erro: "Não há contraproposta para responder." };
  let r: Estado;
  try {
    if (texto(f, "resposta") === "ACEITAR") r = await aplicar(s, u, "Contraproposta aceita", true);
    else {
      const motivo = texto(f, "motivo", 5000);
      if (motivo.length < 5) return { erro: "Explique por que o horário proposto não serve." };
      await gravarSolicitacao(s.id, { status: "Em negociação", motivoDecisao: motivo }, u.email, [`Contraproposta recusada: ${motivo}`], false);
      const para = s.responsavel ? [s.responsavel] : await emailsCom("solicitacao:aprovar");
      await notificar(para, { titulo: "Contraproposta recusada", texto: `${u.nome}: ${motivo}`, link: link(s.id) }, u.email);
      r = { ok: "Resposta enviada. O pedido volta para análise." };
    }
  } catch (e) {
    console.error("responder contraproposta", e);
    return { erro: "Não consegui gravar. Confira a solicitação antes de repetir." };
  }
  fimAcao();
  return r;
}

// ---------- Retirar (quem pediu) ----------

export async function acaoRetirar(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  const s = await pedido(f);
  if (ehErro(s)) return s;
  if (s.solicitante.toLowerCase() !== u.email.toLowerCase()) return { erro: "Só quem fez o pedido pode retirá-lo." };
  if (!ABERTAS.includes(s.status)) return { erro: `Solicitação ${s.status.toLowerCase()}: não dá mais para retirar.` };
  await gravarSolicitacao(s.id, { status: "Retirada", motivoDecisao: "Retirada por quem pediu", decididoEm: new Date() }, u.email, ["Retirada por quem pediu"], false);
  if (s.responsavel) await notificar([s.responsavel], { titulo: "Solicitação retirada", texto: `${u.nome} retirou o pedido de ${quando(s)}.`, link: link(s.id) }, u.email);
  fimAcao();
  return { ok: "Pedido retirado. O horário foi liberado." };
}
