"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPermissao } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";
import { excluirPerfil, listarPerfis, obterPerfil, salvarPerfil } from "@/lib/auth/perfis";
import { contarPorPerfil, esquecerUsuario, listarUsuarios } from "@/lib/auth/usuarios";
import { listarEstudios } from "@/lib/dados/estudios";
import { chaveProibida, lerChaves, mudancasChaves, nomeChave } from "../regras";

export type EstadoPerfil = { erro?: string; ok?: string };

/** Id legível a partir do nome ("Gestor de estúdio" → "gestor-de-estudio"). */
function idDoNome(nome: string) {
  return nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "perfil";
}

export async function acaoSalvarPerfil(_: EstadoPerfil, form: FormData): Promise<EstadoPerfil> {
  const eu = await exigirPermissao("perfis:gerenciar");
  const idForm = String(form.get("id") ?? "");
  const nome = String(form.get("nome") ?? "").trim();
  const descricao = String(form.get("descricao") ?? "").trim().slice(0, 200);
  const restrito = form.get("restrito") === "on";
  if (!nome) return { erro: "Informe o nome do perfil." };
  const estudios = await listarEstudios();
  const chaves = lerChaves(form.get("chaves"), estudios, true);
  if (!chaves) return { erro: "Permissões inválidas. Recarregue a página e tente de novo." };

  const perfis = await listarPerfis();
  const novo = !idForm;
  let id = idForm;
  if (novo) {
    id = idDoNome(nome);
    for (let n = 2; perfis.some((p) => p.id === id); n++) id = `${idDoNome(nome)}-${n}`;
  }
  const atual = novo ? null : await obterPerfil(id);
  if (!novo && !atual) return { erro: "Perfil não encontrado." };
  if (perfis.some((p) => p.id !== id && p.nome.toLowerCase() === nome.toLowerCase())) return { erro: "Já existe um perfil com esse nome." };

  // Perfil que gerencia usuários só é mexido por quem gerencia administradores.
  const gerencia = (cs: Iterable<string>) => [...cs].some((k) => k === "usuarios:gerenciar" || k === "perfis:gerenciar");
  if ((gerencia(chaves) || (atual && gerencia(atual.chaves))) && !pode(eu.acessos, "usuarios:admins")) {
    return { erro: "Só quem gerencia administradores pode editar um perfil que gerencia usuários ou perfis." };
  }
  // Sem expandir o "*": conceder "todos os estúdios" exige ter "todos os estúdios".
  const antes = new Set(atual?.chaves ?? []);
  const proibida = chaveProibida(eu.acessos, antes, chaves);
  if (proibida) return { erro: `Você não pode mudar “${nomeChave(proibida, estudios)}”, porque não tem essa permissão.` };

  const mudancas: string[] = [];
  if (atual && nome !== atual.nome) mudancas.push(`Nome: ${atual.nome} → ${nome}`);
  if (atual && descricao !== atual.descricao) mudancas.push("Descrição alterada");
  if (atual && restrito !== atual.restrito) mudancas.push(restrito ? "Passou a exigir shoppings/marcas" : "Deixou de exigir shoppings/marcas");
  mudancas.push(...mudancasChaves(antes, chaves, estudios));

  try {
    await salvarPerfil(id, { nome, descricao, restrito, chaves: [...chaves] }, eu.email, mudancas, novo);
    // Os usuários do perfil passam a valer com as permissões novas (cache de 1 min nas outras instâncias).
    for (const u of await listarUsuarios()) if (u.perfil === id) esquecerUsuario(u.id);
  } catch (e) {
    console.error(e);
    return { erro: "Não foi possível salvar agora. Tente de novo em instantes." };
  }
  revalidatePath("/usuarios", "layout");
  if (novo) redirect(`/usuarios/perfis/${encodeURIComponent(id)}?criado=1`);
  return { ok: mudancas.length ? "Perfil salvo. Vale para todos os usuários dele." : "Nada mudou." };
}

export async function acaoExcluirPerfil(form: FormData) {
  await exigirPermissao("perfis:gerenciar");
  const id = String(form.get("id") ?? "");
  const p = await obterPerfil(id);
  const emUso = (await contarPorPerfil())[id] ?? 0;
  if (p && !p.padrao && !emUso) await excluirPerfil(id);
  revalidatePath("/usuarios", "layout");
  redirect("/usuarios/perfis");
}
