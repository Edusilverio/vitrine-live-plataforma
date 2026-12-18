"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/auth/sessao";
import { senhaFraca, trocarPropriaSenha } from "@/lib/auth/usuarios";

export type EstadoSenha = { erro?: string; ok?: string };

export async function acaoTrocarSenha(_: EstadoSenha, form: FormData): Promise<EstadoSenha> {
  const eu = await usuarioAtual();
  if (!eu) redirect("/login");
  if (eu.doAmbiente) return { erro: "A senha do acesso principal é definida no servidor (variável VL_ADMIN_SENHA_HASH)." };

  const atual = String(form.get("atual") ?? "");
  const nova = String(form.get("nova") ?? "");
  const confirmacao = String(form.get("confirmacao") ?? "");
  if (nova !== confirmacao) return { erro: "A confirmação não confere com a nova senha." };
  const fraca = senhaFraca(nova);
  if (fraca) return { erro: fraca };

  const erro = await trocarPropriaSenha(eu.id, atual, nova);
  if (erro) return { erro };
  // Limpa as páginas que o navegador guardou enquanto a senha era provisória (elas redirecionavam para cá).
  revalidatePath("/", "layout");
  if (eu.trocarSenha) redirect("/");
  return { ok: "Senha alterada." };
}
