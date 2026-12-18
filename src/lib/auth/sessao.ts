import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { assinarSessao, COOKIE_SESSAO, DURACAO_SESSAO_S, lerSessao } from "./token";
import { buscarUsuario, type Usuario } from "./usuarios";
import { pode, type Permissao } from "./papeis";

/** Usuário logado (relido da fonte de usuários: um usuário removido perde o acesso na hora). */
export async function usuarioAtual(): Promise<Usuario | null> {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  const s = await lerSessao(token);
  if (!s) return null;
  return buscarUsuario(s.sub);
}

/** Para páginas e consultas: exige login e a permissão; senão manda para o login. */
export async function exigirPermissao(permissao: Permissao): Promise<Usuario> {
  const u = await usuarioAtual();
  if (!u) redirect("/login");
  if (u.trocarSenha) redirect("/conta?primeiro=1");
  if (!pode(u.acessos, permissao)) redirect("/sem-acesso");
  return u;
}

/** Grava o cookie de sessão (login por senha ou pelo Google). */
export async function abrirSessao(u: Usuario) {
  const token = await assinarSessao({ sub: u.id, nome: u.nome, email: u.email, perfil: u.perfil });
  (await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_SESSAO_S,
  });
}
