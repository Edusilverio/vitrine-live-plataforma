"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPermissao } from "@/lib/auth/sessao";
import { efetivas, expandir, pode, type Acessos } from "@/lib/auth/papeis";
import { obterPerfil } from "@/lib/auth/perfis";
import {
  atualizarUsuario, criarUsuario, emailAdminAmbiente, excluirUsuario, obterCadastro, redefinirSenha,
} from "@/lib/auth/usuarios";
import { ErroFirestore } from "@/lib/gcp/firestore";
import { lerChave } from "@/lib/dados/contas";
import { listarEstudios } from "@/lib/dados/estudios";
import { hojeSP } from "@/lib/periodo";
import { chaveProibida, lerChaves, mudancasChaves, nomeChave, podeEditarAlvo } from "./regras";

export type EstadoUsuario = { erro?: string; ok?: string; senha?: string; email?: string };

const EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

/** Lista de creators (@usuário do TikTok) separados por vírgula, espaço ou linha. */
function lerCreators(v: FormDataEntryValue | null): string[] | null {
  const lista = String(v ?? "")
    .split(/[\s,;]+/)
    .map((s) => s.trim().replace(/^@/, "").toLowerCase())
    .filter(Boolean);
  return lista.length ? [...new Set(lista)] : null;
}

function mensagemErro(e: unknown): string {
  if (e instanceof ErroFirestore && e.status === 409) return "Já existe um usuário com esse e-mail.";
  if (e instanceof ErroFirestore && e.status === 404) return "Usuário não encontrado.";
  console.error(e);
  return "Não foi possível salvar agora. Tente de novo em instantes.";
}

/** Lê perfil, permissões e escopo do formulário; devolve o acesso pronto para gravar ou uma mensagem de erro. */
async function lerAcessoForm(form: FormData) {
  const perfil = await obterPerfil(String(form.get("perfil") ?? ""));
  if (!perfil) return { erro: "Escolha o perfil de acesso." } as const;
  const estudios = await listarEstudios();
  const ids = estudios.map((e) => e.id);
  const desejadas = lerChaves(form.get("chaves"), estudios, false);
  if (!desejadas) return { erro: "Permissões inválidas. Recarregue a página e tente de novo." } as const;
  const doPerfil = expandir(perfil.chaves, ids);
  const extras = [...desejadas].filter((k) => !doPerfil.has(k));
  const retirados = [...doPerfil].filter((k) => !desejadas.has(k));
  const grupos = [...new Set(form.getAll("grupos").map(String).filter((g) => lerChave(g)))];
  const creators = lerCreators(form.get("creators"));
  if (perfil.restrito && !grupos.length && !creators) return { erro: `O perfil ${perfil.nome} exige pelo menos um shopping ou marca.` } as const;
  const acessos: Acessos = { root: false, base: perfil.chaves, extras, retirados };
  return { perfil, extras, retirados, grupos: grupos.length ? grupos : null, creators, acessos, desejadas, estudios, ids } as const;
}

export async function acaoCriar(_: EstadoUsuario, form: FormData): Promise<EstadoUsuario> {
  const eu = await exigirPermissao("usuarios:gerenciar");
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const nome = String(form.get("nome") ?? "").trim();
  if (!nome) return { erro: "Informe o nome." };
  if (!EMAIL.test(email)) return { erro: "E-mail inválido." };
  if (email === emailAdminAmbiente()) return { erro: "Esse e-mail já é o acesso Root." };
  const a = await lerAcessoForm(form);
  if ("erro" in a) return { erro: a.erro };
  if (!podeEditarAlvo(eu, a.acessos)) return { erro: "Só quem gerencia administradores pode criar alguém que gerencia usuários." };
  const proibida = chaveProibida(eu.acessos, new Set(), a.desejadas);
  if (proibida) return { erro: `Você não pode conceder “${nomeChave(proibida, a.estudios)}”, porque não tem essa permissão.` };

  try {
    const { senhaProvisoria } = await criarUsuario({ email, nome, perfil: a.perfil, extras: a.extras, retirados: a.retirados, grupos: a.grupos, creators: a.creators }, eu.email);
    revalidatePath("/usuarios");
    return { ok: `${nome} foi cadastrado(a).`, senha: senhaProvisoria, email };
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
}

export async function acaoSalvar(_: EstadoUsuario, form: FormData): Promise<EstadoUsuario> {
  const eu = await exigirPermissao("usuarios:gerenciar");
  const id = String(form.get("id") ?? "");
  const nome = String(form.get("nome") ?? "").trim();
  const ativo = form.get("ativo") === "on";
  if (!nome) return { erro: "Informe o nome." };
  const atual = await obterCadastro(id).catch(() => null);
  if (!atual) return { erro: "Usuário não encontrado." };
  const a = await lerAcessoForm(form);
  if ("erro" in a) return { erro: a.erro };
  if (!podeEditarAlvo(eu, atual.acessos) || !podeEditarAlvo(eu, a.acessos)) {
    return { erro: "Só quem gerencia administradores pode alterar alguém que gerencia usuários." };
  }
  if (id === eu.id && (!ativo || !pode(a.acessos, "usuarios:gerenciar"))) {
    return { erro: "Você não pode bloquear a própria conta nem tirar o seu acesso de gerenciar usuários." };
  }
  const antes = efetivas(atual.acessos, a.ids);
  const depois = efetivas(a.acessos, a.ids);
  const proibida = chaveProibida(eu.acessos, antes, depois);
  if (proibida) return { erro: `Você não pode mudar “${nomeChave(proibida, a.estudios)}”, porque não tem essa permissão.` };

  // Modo férias: data do retorno (o acesso volta sozinho nesse dia).
  let feriasAte: string | null = null;
  if (form.get("ferias") === "on") {
    if (id === eu.id) return { erro: "Você não pode colocar o seu próprio acesso em modo férias." };
    feriasAte = String(form.get("feriasAte") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(feriasAte)) return { erro: "Informe o dia do retorno." };
    if (feriasAte <= hojeSP()) return { erro: "O dia do retorno precisa ser depois de hoje." };
  }

  const mudancas: string[] = [];
  if (nome !== atual.nome) mudancas.push(`Nome: ${atual.nome} → ${nome}`);
  if (a.perfil.id !== atual.perfil) mudancas.push(`Perfil: ${atual.perfilNome} → ${a.perfil.nome}`);
  if (ativo !== atual.ativo) mudancas.push(ativo ? "Acesso desbloqueado" : "Acesso bloqueado");
  const feriasAntes = atual.feriasAte && atual.feriasAte > hojeSP() ? atual.feriasAte : null;
  if (feriasAte !== feriasAntes) mudancas.push(feriasAte ? `Modo férias até ${feriasAte.split("-").reverse().join("/")}` : "Fim do modo férias");
  mudancas.push(...mudancasChaves(antes, depois, a.estudios));
  const gAntes = (atual.grupos ?? []).join(","), gDepois = (a.grupos ?? []).join(",");
  const cAntes = (atual.creators ?? []).join(","), cDepois = (a.creators ?? []).join(",");
  if (gAntes !== gDepois || cAntes !== cDepois) mudancas.push(`Escopo: ${a.grupos?.length ?? 0} shopping(s)/marca(s), ${a.creators?.length ?? 0} creator(s) avulso(s)`);

  try {
    await atualizarUsuario(id, { nome, ativo, feriasAte, perfil: a.perfil, extras: a.extras, retirados: a.retirados, grupos: a.grupos, creators: a.creators }, eu.email, mudancas);
    revalidatePath("/usuarios");
    return { ok: mudancas.length ? "Alterações salvas." : "Nada mudou." };
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
}

export async function acaoRedefinirSenha(_: EstadoUsuario, form: FormData): Promise<EstadoUsuario> {
  const eu = await exigirPermissao("usuarios:gerenciar");
  const id = String(form.get("id") ?? "");
  try {
    const u = await obterCadastro(id);
    if (!u) return { erro: "Usuário não encontrado." };
    if (!podeEditarAlvo(eu, u.acessos)) return { erro: "Só quem gerencia administradores pode redefinir a senha de um administrador." };
    const { senhaProvisoria } = await redefinirSenha(id, eu.email);
    return { ok: "Senha redefinida.", senha: senhaProvisoria, email: u.email };
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
}

export async function acaoExcluir(form: FormData) {
  const eu = await exigirPermissao("usuarios:gerenciar");
  const id = String(form.get("id") ?? "");
  const alvo = id ? await obterCadastro(id) : null;
  if (alvo && id !== eu.id && podeEditarAlvo(eu, alvo.acessos)) {
    await excluirUsuario(id);
    revalidatePath("/usuarios");
  }
  redirect("/usuarios");
}

