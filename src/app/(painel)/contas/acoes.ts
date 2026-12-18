"use server";

import { revalidatePath } from "next/cache";
import { exigirPermissao } from "@/lib/auth/sessao";
import { listarContas, salvarConta, type Segmento } from "@/lib/dados/contas";

export type EstadoConta = { erro?: string; ok?: string };

export async function acaoSalvarConta(_: EstadoConta, form: FormData): Promise<EstadoConta> {
  const eu = await exigirPermissao("contas:editar");
  const conta = String(form.get("conta") ?? "").trim();
  const seg = String(form.get("segmento") ?? "");
  const grupo = String(form.get("grupo") ?? "").trim().replace(/\s+/g, " ");
  const segmento: Segmento | null = seg === "shopping" || seg === "marca" ? seg : null;

  const existe = (await listarContas()).some((c) => c.conta === conta);
  if (!existe) return { erro: "Conta não encontrada." };
  if (segmento && !grupo) return { erro: segmento === "shopping" ? "Informe o shopping." : "Informe a marca." };
  if (grupo.length > 80 || grupo.includes(":")) return { erro: "Nome inválido (até 80 caracteres, sem \":\")." };

  try {
    await salvarConta(conta, segmento, segmento ? grupo : null, eu.email);
  } catch (e) {
    console.error(e);
    return { erro: "Não foi possível salvar agora." };
  }
  revalidatePath("/", "layout");
  return { ok: "Salvo" };
}

/** Grava todas as sugestões automáticas ainda não conferidas (as "a conferir" ficam como estão). */
export async function acaoConfirmarSugestoes(): Promise<void> {
  const eu = await exigirPermissao("contas:editar");
  const pendentes = (await listarContas()).filter((c) => c.sugerido && c.segmento && c.grupo);
  for (const c of pendentes) await salvarConta(c.conta, c.segmento, c.grupo, eu.email);
  revalidatePath("/", "layout");
}
