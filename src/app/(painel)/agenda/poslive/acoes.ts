"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";
import { listarUsuarios } from "@/lib/auth/usuarios";
import { minutos, obterItem } from "@/lib/dados/agenda";
import { listarEstudios, listarMarcas } from "@/lib/dados/estudios";
import { notificar } from "@/lib/dados/notificacoes";
import {
  EQUIPE_REAL, fimDaLive, gravar, IMPACTOS, NOTAS_FEEDBACK, obterComentario, obterFeedback, obterOcorrencia, PRAZO_COMENTARIO_MIN, SITUACOES, TEXTOS_FEEDBACK, tiposAtivos, listarTiposOcorrencia, gravarTiposOcorrencia,
} from "@/lib/dados/poslive";

export type Estado = { erro?: string; ok?: string };

async function usuario() {
  const u = await usuarioAtual();
  if (!u || u.trocarSenha) redirect("/login");
  return u;
}
const texto = (f: FormData, k: string, max = 3000) => String(f.get(k) ?? "").trim().slice(0, max);
const br = (d: string) => d.split("-").reverse().join("/");
const horaOk = (h: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
const fim = (liveId: string) => { revalidatePath("/agenda", "layout"); revalidatePath(`/agenda/poslive/${encodeURIComponent(liveId)}`); };

async function descricaoLive(x: { marcaId: string; descricao: string; data: string; inicio: string; fim: string; estudioId: string }) {
  const [marcas, estudios] = await Promise.all([listarMarcas(), listarEstudios()]);
  const nome = marcas.find((m) => m.id === x.marcaId)?.nome || x.descricao || "Live";
  return `${nome} · ${br(x.data)} ${x.inicio}–${x.fim} · ${estudios.find((e) => e.id === x.estudioId)?.nome ?? ""}`;
}

// ---------- Feedback ----------

export async function acaoSalvarFeedback(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  const lido = await obterItem(texto(f, "liveId", 80));
  if (!lido || lido.item.tipo !== "LIVE") return { erro: "Esta live não existe mais." };
  const x = lido.item;
  if (x.status !== "Realizada") return { erro: x.status === "Cancelada" ? "Live cancelada não tem feedback: registre só as ocorrências." : "Marque a live como realizada antes de preencher o feedback." };
  const ant = await obterFeedback(x.id);
  if ((ant?.atualizadoEm?.toISOString() ?? "") !== texto(f, "versao", 40)) return { erro: "Alguém salvou este feedback depois que você abriu a página. Recarregue e refaça a alteração." };
  const preencher = pode(u.acessos, "feedback:preencher", x.estudioId), editar = pode(u.acessos, "feedback:editar", x.estudioId);
  if (ant ? !editar : !preencher && !editar) return { erro: ant ? "Este feedback já foi salvo: só quem tem \"Editar feedback\" neste estúdio pode mudá-lo." : "Seu acesso não permite preencher o feedback neste estúdio." };
  const pedido = texto(f, "status") === "Concluído" ? "Concluído" : "Rascunho";
  if (ant?.status === "Concluído" && pedido !== "Concluído") return { erro: "Feedback concluído não volta a rascunho." };
  const concluir = pedido === "Concluído";

  const inicioReal = texto(f, "inicioReal", 5), fimReal = texto(f, "fimReal", 5);
  for (const [h, nome] of [[inicioReal, "início real"], [fimReal, "término real"]] as const) {
    if ((h || concluir) && !horaOk(h)) return { erro: `Informe o ${nome} no formato HH:MM.` };
  }
  if (concluir && minutos(inicioReal) === minutos(fimReal)) return { erro: "Início e término reais não podem ser iguais." };
  const dados: Record<string, string> = { inicioReal, fimReal };
  for (const [k] of EQUIPE_REAL) dados[k] = texto(f, k, 150);
  for (const [k] of TEXTOS_FEEDBACK) dados[k] = texto(f, k);
  for (const [k, nome, opcoes] of NOTAS_FEEDBACK) {
    const v = texto(f, k, 40);
    if (v && !(opcoes as readonly string[]).includes(v)) return { erro: `Escolha uma opção válida em ${nome.toLowerCase()}.` };
    if (concluir && !v) return { erro: `Para concluir, preencha: ${nome.toLowerCase()}.` };
    dados[k] = v;
  }
  if (concluir && !dados.liveSellerReal) return { erro: "Para concluir, informe quem foi o live seller." };

  const mudancas: string[] = [];
  if (!ant) mudancas.push(concluir ? "Feedback preenchido e concluído" : "Feedback iniciado (rascunho)");
  else {
    const nomes: Record<string, string> = { inicioReal: "Início real", fimReal: "Término real", ...Object.fromEntries([...EQUIPE_REAL, ...TEXTOS_FEEDBACK, ...NOTAS_FEEDBACK].map(([k, n]) => [k, n])) };
    const mudou = Object.keys(dados).filter((k) => (ant as unknown as Record<string, string>)[k] !== dados[k]).map((k) => nomes[k]);
    if (ant.status !== pedido) mudancas.push("Feedback concluído");
    if (mudou.length) mudancas.push(`Alterado: ${mudou.join(", ")}`);
    if (!mudancas.length) return { ok: "Nada mudou." };
  }
  try {
    await gravar("feedbacks", x.id, {
      ...dados, data: x.data, estudioId: x.estudioId, status: pedido, preenchidoPor: ant?.preenchidoPor || u.email,
      ...(concluir && ant?.status !== "Concluído" ? { concluidoEm: new Date() } : {}),
    }, u.email, mudancas, !ant);
  } catch (e) {
    console.error("salvar feedback", e);
    return { erro: "Não consegui gravar. Tente de novo em instantes." };
  }
  fim(x.id);
  return { ok: concluir ? (ant?.status === "Concluído" ? "Alterações salvas." : "Feedback concluído.") : "Rascunho salvo." };
}

// ---------- Ocorrências ----------

export async function acaoSalvarOcorrencia(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  const id = texto(f, "id", 80);
  const ant = id ? await obterOcorrencia(id) : null;
  if (id && !ant) return { erro: "Esta ocorrência não existe mais." };
  const lido = await obterItem(ant?.liveId ?? texto(f, "liveId", 80));
  if (!lido || lido.item.tipo !== "LIVE") return { erro: "Esta live não existe mais." };
  const x = lido.item;
  if (x.status !== "Realizada" && x.status !== "Cancelada" && fimDaLive(x) > Date.now()) return { erro: "Ocorrências são registradas depois da live (ou de uma live cancelada)." };
  if (ant && (ant.atualizadoEm?.toISOString() ?? "") !== texto(f, "versao", 40)) return { erro: "Alguém mudou esta ocorrência depois que você abriu a página. Recarregue e refaça." };
  const preencher = pode(u.acessos, "feedback:preencher", x.estudioId), editar = pode(u.acessos, "feedback:editar", x.estudioId);
  const responsavel = !!ant && ant.responsavel.toLowerCase() === u.email.toLowerCase();
  if (ant ? !editar && !responsavel : !preencher && !editar) return { erro: ant ? "Seu acesso não permite mudar esta ocorrência." : "Seu acesso não permite registrar ocorrências neste estúdio." };

  const categoria = texto(f, "categoria", 60), tipo = texto(f, "tipo", 80);
  if (!(await tiposAtivos())[categoria]?.includes(tipo) && !(ant && ant.categoria === categoria && ant.tipo === tipo)) return { erro: "Escolha a categoria e o tipo da ocorrência." };
  const impacto = texto(f, "impacto", 60), situacao = texto(f, "situacao", 40);
  if (!(IMPACTOS as readonly string[]).includes(impacto)) return { erro: "Escolha o impacto na live." };
  if (!(SITUACOES as readonly string[]).includes(situacao)) return { erro: "Escolha a situação." };
  const bruto = texto(f, "minutosPerdidos", 5);
  const minutosPerdidos = Number(bruto);
  if (bruto === "" || !Number.isInteger(minutosPerdidos) || minutosPerdidos < 0 || minutosPerdidos > 1440) return { erro: "Minutos perdidos: um número inteiro de 0 a 1440." };
  const descricao = texto(f, "descricao"), acaoRealizada = texto(f, "acaoRealizada");
  if (!descricao || !acaoRealizada) return { erro: "Descreva o que aconteceu e como foi tratado (se nada foi feito, escreva isso)." };
  let acaoPendente = "", resp = "", respNome = "", prazo = "";
  if (situacao !== "Resolvido") {
    acaoPendente = texto(f, "acaoPendente"); resp = texto(f, "responsavel", 200).toLowerCase(); prazo = texto(f, "prazo", 10);
    const us = await listarUsuarios();
    const quem = us.find((z) => z.ativo && z.email.toLowerCase() === resp);
    if (!acaoPendente || !quem || !/^\d{4}-\d{2}-\d{2}$/.test(prazo)) return { erro: "Ainda não resolvido: informe a ação pendente, quem cuida dela e o prazo." };
    if (new Date(prazo + "T12:00:00Z").toISOString().slice(0, 10) !== prazo) return { erro: "Prazo inválido." };
    respNome = quem.nome;
  }
  const dados = { liveId: x.id, data: x.data, estudioId: x.estudioId, categoria, tipo, impacto, minutosPerdidos, descricao, acaoRealizada, situacao, acaoPendente, responsavel: resp, responsavelNome: respNome, prazo };
  const mudancas: string[] = [];
  if (!ant) mudancas.push(`Ocorrência registrada: ${categoria} / ${tipo} (${impacto}, ${situacao.toLowerCase()})`);
  else {
    if (ant.situacao !== situacao) mudancas.push(`Situação: ${ant.situacao} → ${situacao}`);
    if (ant.responsavel !== resp) mudancas.push(`Responsável: ${ant.responsavelNome || "—"} → ${respNome || "—"}`);
    if (ant.prazo !== prazo) mudancas.push(`Prazo: ${ant.prazo ? br(ant.prazo) : "—"} → ${prazo ? br(prazo) : "—"}`);
    const outros = ([["categoria", "categoria"], ["tipo", "tipo"], ["impacto", "impacto"], ["minutosPerdidos", "minutos perdidos"], ["descricao", "descrição"], ["acaoRealizada", "tratamento"], ["acaoPendente", "ação pendente"]] as const)
      .filter(([k]) => ant[k] !== dados[k]).map(([, n]) => n);
    if (outros.length) mudancas.push(`Alterado: ${outros.join(", ")}`);
    if (!mudancas.length) return { ok: "Nada mudou." };
  }
  const novoId = ant?.id ?? randomUUID();
  try {
    await gravar("ocorrencias", novoId, { ...dados, ...(ant ? {} : { registradoPor: u.email }) }, u.email, mudancas, !ant);
  } catch (e) {
    console.error("salvar ocorrência", e);
    return { erro: "Não consegui gravar. Tente de novo em instantes." };
  }
  if (resp && (ant?.responsavel !== resp || ant?.situacao === "Resolvido")) {
    await notificar([resp], { titulo: `Ação pendente para você (até ${br(prazo)})`, texto: `${acaoPendente.slice(0, 200)} · ${await descricaoLive(x)}`, link: `/agenda/poslive/${encodeURIComponent(x.id)}#oc-${novoId}` }, u.email);
  }
  fim(x.id);
  return { ok: ant ? "Ocorrência atualizada." : "Ocorrência registrada." };
}

// ---------- Comentários ----------

export async function acaoComentar(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  if (!pode(u.acessos, "comentar") || !pode(u.acessos, "agenda:ver")) return { erro: "Seu acesso não permite comentar." };
  const lido = await obterItem(texto(f, "liveId", 80));
  if (!lido) return { erro: "Esta live não existe mais." };
  const t = texto(f, "texto");
  if (!t) return { erro: "Escreva o comentário." };
  await gravar("comentarios", randomUUID(), { liveId: lido.item.id, autor: u.email, autorNome: u.nome, texto: t }, u.email, ["Comentário publicado"], true);
  fim(lido.item.id);
  revalidatePath(`/agenda/${encodeURIComponent(lido.item.id)}`);
  return { ok: "Comentário publicado." };
}

/** Editar ou excluir: o autor, até alguns minutos depois de publicar; quem administra usuários exclui a qualquer hora, com motivo. */
export async function acaoAlterarComentario(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  const lido = await obterComentario(texto(f, "id", 80));
  if (!lido || lido.c.excluido) return { erro: "Este comentário não existe mais." };
  const { c } = lido;
  const acao = texto(f, "acao");
  const dono = c.autor.toLowerCase() === u.email.toLowerCase() && pode(u.acessos, "comentar");
  const noPrazo = !!c.criadoEm && Date.now() - c.criadoEm.getTime() < PRAZO_COMENTARIO_MIN * 60_000;
  const moderador = pode(u.acessos, "usuarios:gerenciar");
  if (acao === "editar") {
    if (!dono || !noPrazo) return { erro: `Só quem escreveu edita, e só nos primeiros ${PRAZO_COMENTARIO_MIN} minutos.` };
    const t = texto(f, "texto");
    if (!t) return { erro: "Escreva o comentário." };
    if (t === c.texto) return { ok: "Nada mudou." };
    await gravar("comentarios", c.id, { texto: t }, u.email, [`Editado. Antes: ${c.texto.slice(0, 500)}`], false);
  } else {
    const motivo = texto(f, "motivo", 500);
    if (!(dono && noPrazo) && !moderador) return { erro: `Só quem escreveu exclui, e só nos primeiros ${PRAZO_COMENTARIO_MIN} minutos.` };
    if (!(dono && noPrazo) && motivo.length < 5) return { erro: "Escreva o motivo da exclusão." };
    await gravar("comentarios", c.id, { excluidoEm: new Date(), excluidoPor: u.email, motivoExclusao: motivo }, u.email, [`Excluído${motivo ? `. Motivo: ${motivo}` : ""}. Texto: ${c.texto.slice(0, 500)}`], false);
  }
  fim(c.liveId);
  revalidatePath(`/agenda/${encodeURIComponent(c.liveId)}`);
  return { ok: acao === "editar" ? "Comentário editado." : "Comentário excluído." };
}

// ---------- Catálogo de tipos de ocorrência (root e admin) ----------

export async function acaoSalvarTipos(_: Estado, f: FormData): Promise<Estado> {
  const u = await usuario();
  if (!u.acessos.root && u.perfil !== "admin") return { erro: "Só o administrador edita o catálogo de ocorrências." };
  const atuais = await listarTiposOcorrencia();
  const ligados = new Set(f.getAll("ativo").map(String));
  const itens = atuais.map((t, i) => ({ ...t, ativo: ligados.has(String(i)) }));
  const mudancas: string[] = [];
  itens.forEach((t, i) => { if (t.ativo !== atuais[i].ativo) mudancas.push(`${t.ativo ? "Reativado" : "Desativado"}: ${t.categoria} / ${t.tipo}`); });
  const cat = (texto(f, "novaCategoria", 60) || texto(f, "categoria", 60)).trim(), tipo = texto(f, "novoTipo", 80);
  if (tipo) {
    if (!cat) return { erro: "Escolha ou escreva a categoria do tipo novo." };
    const igual = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }) === 0;
    const ja = itens.find((t) => igual(t.categoria, cat) && igual(t.tipo, tipo));
    if (ja) return { erro: `${ja.categoria} / ${ja.tipo} já existe${ja.ativo ? "" : " (desativado: marque para reativar)"}.` };
    const nomeCat = itens.find((t) => igual(t.categoria, cat))?.categoria ?? cat;
    itens.push({ categoria: nomeCat, tipo, ativo: true });
    mudancas.push(`Tipo novo: ${nomeCat} / ${tipo}`);
  }
  if (!mudancas.length) return { ok: "Nada mudou." };
  await gravarTiposOcorrencia(itens, u.email, mudancas);
  revalidatePath("/agenda/poslive", "layout");
  return { ok: "Catálogo salvo." };
}
