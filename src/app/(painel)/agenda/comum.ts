import "server-only";
import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";
import type { Estudio } from "@/lib/dados/estudios";

/** Quem vê a agenda e o que pode fazer em cada estúdio. */
export async function acessoAgenda() {
  const u = await usuarioAtual();
  if (!u) redirect("/login");
  if (u.trocarSenha) redirect("/conta?primeiro=1");
  if (!pode(u.acessos, "agenda:ver")) redirect("/sem-acesso");
  const a = u.acessos;
  return {
    u,
    slots: pode(a, "slots:consultar"),
    bloquear: pode(a, "slots:bloquear"),
    externa: pode(a, "live:cadastrar_externa"),
    cadastrarEm: (e: Estudio) => e.ativo && pode(a, "live:cadastrar", e.id) && (e.categoria !== "EXTERNO" || pode(a, "live:cadastrar_externa")),
    editarEm: (id: string) => pode(a, "live:editar", id),
    cancelarEm: (id: string) => pode(a, "live:cancelar", id),
    realizarEm: (id: string) => pode(a, "live:registrar_realizacao", id),
  };
}

/** Quem usa o pós-live: vê todos (feedback:ver) e/ou preenche e corrige nos estúdios autorizados. */
export async function acessoPosLive(exigir = true) {
  const base = await acessoAgenda();
  const a = base.u.acessos;
  const p = {
    ver: pode(a, "feedback:ver"),
    preencherEm: (e: string) => pode(a, "feedback:preencher", e),
    editarEm: (e: string) => pode(a, "feedback:editar", e),
    comentar: pode(a, "comentar"),
    moderar: pode(a, "usuarios:gerenciar"),
    algum: ["feedback:ver", "feedback:preencher", "feedback:editar"].some((k) => pode(a, k)),
  };
  if (exigir && !p.algum) redirect("/sem-acesso");
  /** Vê o pós-live das lives deste estúdio? */
  const verEm = (e: string) => p.ver || p.preencherEm(e) || p.editarEm(e);
  return { ...base, pos: { ...p, verEm } };
}

/** Quem usa as solicitações: pede (live, alteração, cancelamento) e/ou decide. */
export async function acessoSolicitacoes() {
  const base = await acessoAgenda();
  const a = base.u.acessos;
  const s = {
    live: pode(a, "solicitacao:live"), alteracao: pode(a, "solicitacao:alteracao"), cancelamento: pode(a, "solicitacao:cancelamento"),
    aprovar: pode(a, "solicitacao:aprovar"), contrapropor: pode(a, "solicitacao:aprovar") && pode(a, "solicitacao:contrapropor"),
  };
  return { ...base, sol: { ...s, algum: s.live || s.alteracao || s.cancelamento || s.aprovar } };
}
