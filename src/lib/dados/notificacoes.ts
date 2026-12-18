import "server-only";
import { randomUUID } from "node:crypto";
import * as fs from "@/lib/gcp/firestore";
import { pode } from "@/lib/auth/papeis";
import { listarUsuarios } from "@/lib/auth/usuarios";
import { listarProfissionais } from "@/lib/dados/estudios";
import { EQUIPE, type ItemAgenda } from "@/lib/dados/agenda";

// Avisos do sininho (fase 4, 16/12/2026): notificacoes/{id} = { para (e-mail), titulo, texto, link, criadoEm, lida }.
// Quem recebe: quem está na equipe de uma live (escalado, retirado, live mudou ou foi cancelada) e as partes de
// uma solicitação (pedido novo para quem aprova; decisão e contraproposta para quem pediu).

export type Notificacao = { id: string; titulo: string; texto: string; link: string; criadoEm: string; lida: boolean };
const MAX = 40;

const txt = (v: fs.Valor | undefined) => (typeof v === "string" ? v : "");
const norm = (s: string) => s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ");

/** Grava o aviso para cada e-mail (menos quem fez a ação). Falha aqui nunca derruba a ação principal. */
export async function notificar(paras: string[], n: { titulo: string; texto: string; link: string }, exceto = "") {
  const alvo = [...new Set(paras.map((p) => p.trim().toLowerCase()).filter((p) => p.includes("@") && p !== exceto.toLowerCase()))];
  await Promise.all(alvo.map((para) =>
    fs.criar("notificacoes", randomUUID(), { para, titulo: n.titulo.slice(0, 160), texto: n.texto.slice(0, 600), link: n.link, criadoEm: new Date(), lida: false })
      .catch((e) => console.error("notificar", para, e))));
}

export async function minhasNotificacoes(email: string): Promise<Notificacao[]> {
  const e = email.trim().toLowerCase();
  const docs = await fs.intervalo("notificacoes", "para", e, e);
  return docs
    .map((d) => ({ id: d._id, titulo: txt(d.titulo), texto: txt(d.texto), link: txt(d.link), criadoEm: d.criadoEm instanceof Date ? d.criadoEm.toISOString() : "", lida: d.lida === true }))
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
    .slice(0, MAX);
}

export async function marcarLidas(email: string) {
  const lista = (await minhasNotificacoes(email)).filter((n) => !n.lida);
  await Promise.all(lista.map((n) => fs.atualizar("notificacoes", n.id, { lida: true }).catch((e) => console.error("marcar lida", e))));
}

/** E-mails de quem tem a permissão (ex.: aprovar solicitações). */
export async function emailsCom(permissao: string): Promise<string[]> {
  const us = await listarUsuarios();
  return us.filter((u) => u.ativo && pode(u.acessos, permissao)).map((u) => u.email);
}

/** E-mail de cada nome da equipe: o usuário ligado ao profissional; senão, o usuário com o mesmo nome. */
async function emailsPorNome(): Promise<Map<string, string>> {
  const [pessoas, us] = await Promise.all([listarProfissionais(), listarUsuarios()]);
  const m = new Map<string, string>();
  for (const u of us) if (u.ativo && u.email) m.set(norm(u.nome), u.email);
  for (const p of pessoas) if (p.usuario?.includes("@")) m.set(norm(p.nome), p.usuario);
  return m;
}

type Equipe = Pick<ItemAgenda, "accountManager" | "liveSeller" | "especialista" | "moderador" | "tecnicoAV">;
const PAPEIS: [keyof Equipe, string][] = [["accountManager", "Account manager"], ...EQUIPE.map(([k, n]) => [k, n] as [keyof Equipe, string])];
const pessoasDe = (x: Partial<Equipe> | null) => {
  const m = new Map<string, string[]>();
  if (x) for (const [k, papel] of PAPEIS) for (const nome of String(x[k] ?? "").split(/[,;/]| e /).map((s) => s.trim()).filter(Boolean)) m.set(norm(nome), [...(m.get(norm(nome)) ?? []), papel]);
  return m;
};

/**
 * Avisa a equipe da live depois de uma gravação: quem entrou, quem saiu e, para quem ficou, se mudou
 * horário/estúdio ou se a live foi cancelada.
 */
export async function avisarEquipe(o: {
  antes: (Equipe & { data: string; inicio: string; fim: string; estudioId: string }) | null;
  depois: Equipe & { data: string; inicio: string; fim: string; estudioId: string; status: string };
  id: string; quando: string; nome: string; estudio: string; por: string;
}) {
  try {
    const emails = await emailsPorNome();
    const a = pessoasDe(o.antes), d = pessoasDe(o.depois);
    const link = `/agenda/${encodeURIComponent(o.id)}`;
    const desc = `${o.nome} · ${o.quando} · ${o.estudio}`;
    const mudou = !!o.antes && (o.antes.data !== o.depois.data || o.antes.inicio !== o.depois.inicio || o.antes.fim !== o.depois.fim || o.antes.estudioId !== o.depois.estudioId);
    const cancelada = o.depois.status === "Cancelada";
    const envios: Promise<void>[] = [];
    for (const [nome, papeis] of d) {
      const email = emails.get(nome);
      if (!email) continue;
      if (cancelada) envios.push(notificar([email], { titulo: "Live cancelada", texto: desc, link }, o.por));
      else if (!a.has(nome)) envios.push(notificar([email], { titulo: `Você está na equipe: ${papeis.join(" e ")}`, texto: desc, link }, o.por));
      else if (mudou) envios.push(notificar([email], { titulo: "Live mudou de horário ou estúdio", texto: desc, link }, o.por));
    }
    if (!cancelada) for (const [nome] of a) {
      const email = emails.get(nome);
      if (email && !d.has(nome)) envios.push(notificar([email], { titulo: "Você saiu da equipe da live", texto: desc, link }, o.por));
    }
    await Promise.all(envios);
  } catch (e) {
    console.error("avisar equipe", e);
  }
}
