import "server-only";
import { NOME_PERMISSAO, POR_ESTUDIO, pode, type Acessos } from "@/lib/auth/papeis";
import type { Usuario } from "@/lib/auth/usuarios";
import type { Estudio } from "@/lib/dados/estudios";

// Regras de quem mexe em quê (conferidas no servidor em toda gravação):
// 1. Só se concede ou retira o que a própria pessoa tem (ninguém dá mais acesso do que tem).
// 2. Quem gerencia usuários é "administrador": só é editado por quem tem "Gerenciar administradores" (ou pelo Root).
// 3. Ninguém tira o próprio acesso de gerenciar usuários nem bloqueia a própria conta.

export function ehAdministrador(a: Acessos) {
  return pode(a, "usuarios:gerenciar") || pode(a, "perfis:gerenciar");
}

export function podeEditarAlvo(eu: Usuario, alvo: Acessos): boolean {
  if (eu.acessos.root) return true;
  if (!pode(eu.acessos, "usuarios:gerenciar")) return false;
  return !ehAdministrador(alvo) || pode(eu.acessos, "usuarios:admins");
}

/** A pessoa pode mexer nesta chave? ("perm", "estudio|perm" ou "*|perm"). */
export function podeConceder(eu: Acessos, chave: string): boolean {
  if (eu.root) return true;
  const [a, b] = chave.split("|");
  if (b === undefined) return pode(eu, a);
  if (a === "*") return pode(eu, b) && (eu.base.includes(chave) || eu.extras.includes(chave)) && !eu.retirados.some((r) => r.endsWith(`|${b}`));
  return pode(eu, b, a);
}

/** Primeira chave alterada que a pessoa não pode mexer (ou null se pode todas). */
export function chaveProibida(eu: Acessos, antes: Set<string>, depois: Set<string>): string | null {
  for (const k of new Set([...antes, ...depois])) if (antes.has(k) !== depois.has(k) && !podeConceder(eu, k)) return k;
  return null;
}

/** Nome legível de uma chave: "Cadastrar live (Estúdio Central)". */
export function nomeChave(chave: string, estudios: Estudio[]): string {
  const [a, b] = chave.split("|");
  if (b === undefined) return NOME_PERMISSAO[a] ?? a;
  const onde = a === "*" ? "todos os estúdios" : estudios.find((e) => e.id === a)?.nome ?? "estúdio removido";
  return `${NOME_PERMISSAO[b] ?? b} (${onde})`;
}

/** Linhas do histórico com o que mudou nas permissões. */
export function mudancasChaves(antes: Set<string>, depois: Set<string>, estudios: Estudio[]): string[] {
  const deu = [...depois].filter((k) => !antes.has(k)).map((k) => nomeChave(k, estudios));
  const tirou = [...antes].filter((k) => !depois.has(k)).map((k) => nomeChave(k, estudios));
  const linhas: string[] = [];
  if (deu.length) linhas.push(`Concedeu: ${deu.join(", ")}`);
  if (tirou.length) linhas.push(`Retirou: ${tirou.join(", ")}`);
  return linhas;
}

/** Lê a lista de chaves enviada pela tela (JSON), só com formatos válidos. */
export function lerChaves(v: FormDataEntryValue | null, estudios: Estudio[], aceitaTodos: boolean): Set<string> | null {
  let lista: unknown;
  try { lista = JSON.parse(String(v ?? "[]")); } catch { return null; }
  if (!Array.isArray(lista)) return null;
  const ids = new Set(estudios.map((e) => e.id));
  const ok = new Set<string>();
  for (const k of lista) {
    if (typeof k !== "string") return null;
    const [a, b] = k.split("|");
    if (b === undefined) { if (NOME_PERMISSAO[a]) ok.add(k); continue; }
    if (POR_ESTUDIO.includes(b) && ((aceitaTodos && a === "*") || ids.has(a))) ok.add(k);
  }
  return ok;
}
