"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";
import { listarEstudios, listarMarcas } from "@/lib/dados/estudios";
import {
  ABERTOS, apagarBloqueio, EQUIPE, faixa, hora, gravarItem, instante, lerPeriodo, NOME_TIPO, obterBloqueio, obterItem, ocupacoes, PLATAFORMAS, REGRAS, validarHorario,
  type ItemAgenda, type Tipo,
} from "@/lib/dados/agenda";
import { avisarEquipe } from "@/lib/dados/notificacoes";

export type Estado = { erro?: string; ok?: string };

async function usuario() {
  const u = await usuarioAtual();
  if (!u || u.trocarSenha) redirect("/login");
  return u;
}
const texto = (f: FormData, k: string, max = 160) => String(f.get(k) ?? "").trim().slice(0, max);
const br = (d: string) => d.split("-").reverse().join("/");
const versao = (x: ItemAgenda) => x.atualizadoEm?.toISOString() ?? "";
const fim = () => { revalidatePath("/agenda", "layout"); };

// ---------- Live ou compromisso: criar e editar ----------

export async function acaoSalvarLive(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  const id = texto(f, "id", 80);
  const lido = id ? await obterItem(id) : null;
  if (id && !lido) return { erro: "Esta live não existe mais." };
  const original = lido?.item ?? null;
  if (original && texto(f, "versao") !== versao(original)) return { erro: "Alguém mudou esta live depois que você abriu a página. Recarregue e refaça a alteração." };
  if (original && (!ABERTOS.includes(original.status) || original.tipo === "SLOT")) return { erro: `Live ${original.status.toLowerCase()} não pode mais ser editada.` };

  const tipo = (texto(f, "tipo") === "COMPROMISSO" ? "COMPROMISSO" : "LIVE") as Tipo;
  const estudios = await listarEstudios();
  const estudio = estudios.find((e) => e.id === texto(f, "estudioId") && e.ativo);
  if (!estudio) return { erro: "Escolha um estúdio ativo." };
  const acao = original ? "live:editar" : "live:cadastrar";
  if (!pode(u.acessos, acao, estudio.id) || (original && !pode(u.acessos, acao, original.estudioId)))
    return { erro: `Seu acesso não permite ${original ? "editar" : "cadastrar"} lives em ${estudio.nome}.` };
  if (!original && estudio.categoria === "EXTERNO" && !pode(u.acessos, "live:cadastrar_externa")) return { erro: "Seu acesso não permite cadastrar live fora dos estúdios da agência." };

  const data = texto(f, "data", 10), inicio = texto(f, "inicio", 5), fimH = texto(f, "fim", 5);
  const marcaId = texto(f, "marcaId", 80);
  const marcas = await listarMarcas();
  const marca = marcas.find((m) => m.id === marcaId);
  if (tipo === "LIVE" && (!marca || (!marca.ativo && marca.id !== original?.marcaId))) return { erro: "Escolha a marca da live." };
  const descricao = texto(f, "descricao", 160);
  if (tipo === "COMPROMISSO" && !descricao) return { erro: "Descreva o compromisso (ex.: gravação, visita, manutenção)." };
  const plataformas = PLATAFORMAS.filter((p) => f.getAll("plataformas").includes(p));
  if (tipo === "LIVE" && !plataformas.length) return { erro: "Marque ao menos uma plataforma." };
  const status = texto(f, "status");
  if (!ABERTOS.includes(status as never)) return { erro: "Escolha o status: proposta, planejada ou confirmada." };
  const accountManager = texto(f, "accountManager", 150);
  if (tipo === "LIVE" && !accountManager) return { erro: "Informe o account manager da live." };
  const equipe = Object.fromEntries(EQUIPE.map(([k]) => [k, texto(f, k, 150)])) as Record<(typeof EQUIPE)[number][0], string>;
  const observacoes = texto(f, "observacoes", 5000), justificativa = texto(f, "justificativa", 5000);

  // Só equipe e observações mudaram: vale até a live acabar, sem a regra de antecedência.
  const soEquipe = !!original && original.data === data && original.inicio === inicio && original.fim === fimH && original.estudioId === estudio.id
    && original.status === status && original.marcaId === marcaId && original.tipo === tipo;
  let excepcional = false;
  if (soEquipe) {
    const fx = faixa(original!);
    if (fx && instante(original!.data, original!.inicio) + (fx.f - fx.i) * 60_000 < Date.now()) return { erro: "A live já terminou: não dá mais para editar." };
  } else {
    const { itens, bloqueios, reservas } = await lerPeriodo(data, data);
    const v = validarHorario({ data, inicio, fim: fimH, estudio, original }, itens, bloqueios, Date.now(), reservas);
    if ("erro" in v) return v;
    excepcional = v.excepcional;
  }
  if (excepcional) {
    const perm = original ? "live:editar_excecao" : "live:cadastrar_excecao";
    if (!pode(u.acessos, perm, estudio.id) || (original && !pode(u.acessos, perm, original.estudioId)))
      return { erro: `Faltam menos de ${REGRAS.antecedenciaH} h para a live: seu acesso não permite ${original ? "mudar" : "cadastrar"} fora da regra. Peça a quem gerencia o estúdio.` };
    if (justificativa.length < 10) return { erro: `Faltam menos de ${REGRAS.antecedenciaH} h para a live: escreva a justificativa (ao menos 10 letras).` };
  }

  const dados = {
    tipo, data, inicio, fim: fimH, estudioId: estudio.id, marcaId: marca?.id ?? "", descricao: tipo === "LIVE" ? (descricao || marca?.nome || "") : descricao,
    plataformas: [...plataformas], status, accountManager, observacoes, ...equipe,
  };
  const novoId = original?.id ?? randomUUID();
  const mudancas: string[] = [];
  const nomeEst = (id: string) => estudios.find((e) => e.id === id)?.nome ?? id;
  if (!original) {
    mudancas.push(`${NOME_TIPO[tipo]} cadastrada: ${br(data)} ${inicio}–${fimH}, ${estudio.nome}${marca ? `, ${marca.nome}` : ""} (${status})`);
  } else {
    if (original.data !== data || original.inicio !== inicio || original.fim !== fimH) mudancas.push(`Horário: ${br(original.data)} ${original.inicio}–${original.fim} → ${br(data)} ${inicio}–${fimH}`);
    if (original.estudioId !== estudio.id) mudancas.push(`Estúdio: ${nomeEst(original.estudioId)} → ${estudio.nome}`);
    if (original.marcaId !== dados.marcaId) mudancas.push(`Marca: ${marcas.find((m) => m.id === original.marcaId)?.nome ?? (original.descricao || "—")} → ${marca?.nome ?? "—"}`);
    if (original.status !== status) mudancas.push(`Status: ${original.status} → ${status}`);
    if (original.plataformas.join(",") !== dados.plataformas.join(",")) mudancas.push(`Plataformas: ${dados.plataformas.join(", ") || "—"}`);
    if (original.accountManager !== accountManager) mudancas.push(`Account manager: ${accountManager || "—"}`);
    for (const [k, nome] of EQUIPE) if (original[k] !== equipe[k]) mudancas.push(`${nome}: ${original[k] || "—"} → ${equipe[k] || "—"}`);
    if (original.descricao !== dados.descricao && tipo === "COMPROMISSO") mudancas.push(`Descrição: ${dados.descricao}`);
    if (original.observacoes !== observacoes) mudancas.push("Observações alteradas");
    if (!mudancas.length) return { ok: "Nada mudou." };
  }
  if (excepcional) mudancas.push(`Fora da regra de ${REGRAS.antecedenciaH} h. Justificativa: ${justificativa}`);
  try {
    await gravarItem("agenda", novoId, { ...dados, ...(original ? {} : { origem: "plataforma" }), ...(excepcional ? { ultimaJustificativa: justificativa } : {}) }, u.email, mudancas, !original);
  } catch (e) {
    console.error("salvar live", e);
    return { erro: "Não consegui gravar. Tente de novo em instantes." };
  }
  if (tipo === "LIVE") await avisarEquipe({ antes: original, depois: { ...dados, status }, id: novoId, quando: `${br(data)} ${inicio}–${fimH}`, nome: marca?.nome ?? dados.descricao, estudio: estudio.nome, por: u.email });
  fim();
  if (!original) redirect(`/agenda/${novoId}?criada=1`);
  return { ok: excepcional ? "Live salva (fora da regra, com justificativa no histórico)." : "Live salva." };
}

// ---------- Cancelar ----------

export async function acaoCancelarLive(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  const lido = await obterItem(texto(f, "id", 80));
  if (!lido) return { erro: "Esta live não existe mais." };
  const x = lido.item;
  if (texto(f, "versao") !== versao(x)) return { erro: "Alguém mudou esta live depois que você abriu a página. Recarregue antes de cancelar." };
  if (!ABERTOS.includes(x.status) || x.tipo === "SLOT") return { erro: `Live ${x.status.toLowerCase()} não pode ser cancelada.` };
  if (!pode(u.acessos, "live:cancelar", x.estudioId)) return { erro: "Seu acesso não permite cancelar lives neste estúdio." };
  const inicio = instante(x.data, x.inicio), agora = Date.now();
  if (inicio <= agora) return { erro: "A live já começou ou já passou: não dá para cancelar." };
  const excepcional = inicio - agora < REGRAS.antecedenciaH * 3_600_000;
  if (excepcional && !pode(u.acessos, "live:cancelar_excecao", x.estudioId)) return { erro: `Faltam menos de ${REGRAS.antecedenciaH} h: seu acesso não permite cancelar fora da regra. Peça a quem gerencia o estúdio.` };
  const motivo = texto(f, "motivo", 5000);
  if (motivo.length < 5) return { erro: "Escreva o motivo do cancelamento." };
  try {
    await gravarItem("agenda", x.id, { status: "Cancelada", motivoCancelamento: motivo }, u.email,
      [`Cancelada${excepcional ? ` com menos de ${REGRAS.antecedenciaH} h de antecedência` : ""}. Motivo: ${motivo}`], false);
  } catch (e) {
    console.error("cancelar live", e);
    return { erro: "Não consegui gravar. Tente de novo em instantes." };
  }
  const est = (await listarEstudios()).find((e) => e.id === x.estudioId)?.nome ?? "";
  await avisarEquipe({ antes: x, depois: { ...x, status: "Cancelada" }, id: x.id, quando: `${br(x.data)} ${x.inicio}–${x.fim}`, nome: x.descricao, estudio: est, por: u.email });
  fim();
  return { ok: "Live cancelada." };
}

// ---------- Marcar como realizada ----------

export async function acaoRealizada(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  const lido = await obterItem(texto(f, "id", 80));
  if (!lido) return { erro: "Esta live não existe mais." };
  const x = lido.item;
  if (x.tipo !== "LIVE" || !ABERTOS.includes(x.status)) return { erro: "Só live proposta, planejada ou confirmada pode ser marcada como realizada." };
  if (!pode(u.acessos, "live:registrar_realizacao", x.estudioId)) return { erro: "Seu acesso não permite registrar a realização neste estúdio." };
  if (instante(x.data, x.inicio) > Date.now()) return { erro: "A live ainda não começou." };
  await gravarItem("agenda", x.id, { status: "Realizada" }, u.email, [`Status: ${x.status} → Realizada`], false);
  fim();
  return { ok: "Live marcada como realizada." };
}

// ---------- Bloqueios ----------

export async function acaoSalvarBloqueio(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  if (!pode(u.acessos, "slots:bloquear")) return { erro: "Seu acesso não permite bloquear horários." };
  const id = texto(f, "id", 80);
  const atual = id ? await obterBloqueio(id) : null;
  if (id && !atual) return { erro: "Este bloqueio não existe mais." };
  const estudio = (await listarEstudios()).find((e) => e.id === texto(f, "estudioId"));
  if (!estudio) return { erro: "Escolha o estúdio." };
  const data = texto(f, "data", 10), inicio = texto(f, "inicio", 5), fimH = texto(f, "fim", 5), motivo = texto(f, "motivo", 300);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: "Informe a data." };
  const fx = faixa({ inicio, fim: fimH });
  if (!fx) return { erro: "Horário inválido: use HH:MM, com início e fim diferentes." };
  if (!motivo) return { erro: "Escreva o motivo do bloqueio." };
  const { itens, reservas } = await lerPeriodo(data, data);
  const choque = ocupacoes(estudio, data, itens.filter((x) => x.tipo === "LIVE"), [], undefined, reservas).find((o) => fx.i < o.fim && fx.f > o.inicio);
  if (choque) return { erro: `Já há ${choque.tipo === "reserva" ? "um horário pré-reservado por solicitação" : "uma live (ou a montagem dela)"} das ${hora(choque.inicio)} às ${hora(choque.fim)} neste horário. Mude a live antes de bloquear.` };
  const novoId = atual?.id ?? randomUUID();
  const mudancas = atual
    ? [`Bloqueio: ${br(atual.data)} ${atual.inicio}–${atual.fim} → ${br(data)} ${inicio}–${fimH}`, ...(atual.motivo !== motivo ? [`Motivo: ${motivo}`] : [])]
    : [`Bloqueio criado: ${br(data)} ${inicio}–${fimH}, ${estudio.nome}. Motivo: ${motivo}`];
  await gravarItem("bloqueios", novoId, { estudioId: estudio.id, data, inicio, fim: fimH, motivo }, u.email, mudancas, !atual);
  fim();
  redirect(`/agenda?v=dia&d=${data}`);
}

export async function acaoExcluirBloqueio(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  if (!pode(u.acessos, "slots:bloquear")) return { erro: "Seu acesso não permite mexer em bloqueios." };
  const b = await obterBloqueio(texto(f, "id", 80));
  if (!b) return { erro: "Este bloqueio não existe mais." };
  await apagarBloqueio(b.id);
  console.info(`bloqueio ${b.id} (${b.data} ${b.inicio}–${b.fim}, ${b.estudioId}) removido por ${u.email}`);
  fim();
  redirect(`/agenda?v=dia&d=${b.data}`);
}

// ---------- Ligação com a live do TikTok (fase 3) ----------

export async function acaoVincularTikTok(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  const lido = await obterItem(texto(f, "id", 80));
  if (!lido) return { erro: "Esta live não existe mais." };
  const x = lido.item;
  if (!pode(u.acessos, "live:editar", x.estudioId) && !pode(u.acessos, "live:registrar_realizacao", x.estudioId))
    return { erro: "Seu acesso não permite ligar esta live ao TikTok." };
  const modo = texto(f, "modo");
  const rooms = f.getAll("rooms").map((r) => String(r)).filter((r) => /^\d{10,25}$/.test(r));
  let dados: { vinculo: string; roomIds: string[] }, mud: string;
  if (modo === "auto") { dados = { vinculo: "auto", roomIds: [] }; mud = "Ligação com o TikTok: volta ao automático"; }
  else if (modo === "nenhuma") { dados = { vinculo: "manual", roomIds: [] }; mud = "Ligação com o TikTok: não houve live no TikTok (confirmado)"; }
  else {
    if (!rooms.length) return { erro: "Marque ao menos uma live do TikTok, ou escolha \"Não houve live no TikTok\"." };
    dados = { vinculo: "manual", roomIds: rooms }; mud = `Ligação com o TikTok: ${rooms.join(", ")}`;
  }
  if (x.vinculo === dados.vinculo && x.roomIds.join(",") === dados.roomIds.join(",")) return { ok: "Nada mudou." };
  await gravarItem("agenda", x.id, dados, u.email, [mud], false);
  fim();
  return { ok: "Ligação salva." };
}
