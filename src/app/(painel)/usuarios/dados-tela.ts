import "server-only";
import { efetivas, expandir, POR_ESTUDIO, TODAS, type Acessos } from "@/lib/auth/papeis";
import { listarPerfis } from "@/lib/auth/perfis";
import type { Usuario } from "@/lib/auth/usuarios";
import { listarEstudios, NOME_CATEGORIA } from "@/lib/dados/estudios";
import type { PerfilOpcao } from "./formularios";
import type { EstudioOpcao } from "./permissoes-ui";
import { podeConceder } from "./regras";

/** Perfis, estúdios e as chaves que quem edita pode mexer (para as telas de usuário e de perfil). */
export async function dadosTelaAcesso(eu: Usuario, comTodos = false) {
  const [perfis, estudiosTodos] = await Promise.all([listarPerfis(), listarEstudios()]);
  const estudios = estudiosTodos.filter((e) => e.ativo);
  const ids = estudios.map((e) => e.id);
  const opcoesPerfis: PerfilOpcao[] = perfis.map((p) => ({ id: p.id, nome: p.nome, descricao: p.descricao, restrito: p.restrito, chaves: [...expandir(p.chaves, ids)] }));
  const opcoesEstudios: EstudioOpcao[] = estudios.map((e) => ({ id: e.id, nome: e.nome, categoria: NOME_CATEGORIA[e.categoria] }));
  const todas = [...TODAS, ...ids.flatMap((e) => POR_ESTUDIO.map((p) => `${e}|${p}`)), ...(comTodos ? POR_ESTUDIO.map((p) => `*|${p}`) : [])];
  const podeMexer = todas.filter((k) => podeConceder(eu.acessos, k));
  return { perfis, opcoesPerfis, opcoesEstudios, podeMexer, ids };
}

export const chavesConcretas = (a: Acessos, ids: string[]) => [...efetivas(a, ids)];
