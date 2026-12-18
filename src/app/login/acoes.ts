"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { verificarCredenciais } from "@/lib/auth/usuarios";
import { COOKIE_SESSAO } from "@/lib/auth/token";
import { abrirSessao } from "@/lib/auth/sessao";

// Limite simples de tentativas por IP + e-mail (memória do processo; na v2, mover para o banco).
const JANELA_MS = 15 * 60 * 1000;
const MAX_TENTATIVAS = 5;          // por IP + e-mail
const MAX_POR_EMAIL = 20;          // por e-mail, de qualquer IP (o IP vem de cabeçalho e pode ser forjado)
const tentativas = new Map<string, { n: number; desde: number }>();

function bloqueado(chave: string, max = MAX_TENTATIVAS): boolean {
  const t = tentativas.get(chave);
  if (!t) return false;
  if (Date.now() - t.desde > JANELA_MS) {
    tentativas.delete(chave);
    return false;
  }
  return t.n >= max;
}

function registrarFalha(chave: string) {
  const t = tentativas.get(chave);
  if (!t || Date.now() - t.desde > JANELA_MS) tentativas.set(chave, { n: 1, desde: Date.now() });
  else t.n++;
}

export type EstadoLogin = { erro?: string; email?: string };

function destinoSeguro(v: FormDataEntryValue | null): string {
  const s = typeof v === "string" ? v : "";
  // Só caminhos internos (evita redirecionamento aberto para outro site).
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : "/";
}

export async function entrar(_anterior: EstadoLogin, form: FormData): Promise<EstadoLogin> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const senha = String(form.get("senha") ?? "");
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const chave = `${ip}|${email}`;

  if (!email || !senha) return { erro: "Informe e-mail e senha.", email };
  if (bloqueado(chave) || bloqueado(`*|${email}`, MAX_POR_EMAIL)) return { erro: "Muitas tentativas. Aguarde 15 minutos e tente de novo.", email };

  const usuario = await verificarCredenciais(email, senha);
  if (!usuario) {
    registrarFalha(chave);
    registrarFalha(`*|${email}`);
    return { erro: "E-mail ou senha incorretos.", email };
  }
  tentativas.delete(chave);
  if ("feriasAte" in usuario) {
    const [a, m, d] = usuario.feriasAte.split("-");
    return { erro: `Seu acesso está em modo férias até ${d}/${m}/${a}. Ele volta automaticamente nesse dia.`, email };
  }

  await abrirSessao(usuario);
  redirect(destinoSeguro(form.get("voltar")));
}

export async function sair() {
  (await cookies()).delete(COOKIE_SESSAO);
  redirect("/login");
}
