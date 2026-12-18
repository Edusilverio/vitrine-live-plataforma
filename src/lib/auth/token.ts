// Assinatura e leitura do token de sessão (JWT HS256). Sem "server-only" porque o proxy também usa.
import { SignJWT, jwtVerify } from "jose";

export const COOKIE_SESSAO = "vl_sessao";
export const DURACAO_SESSAO_S = 60 * 60 * 10; // 10 h: um dia de trabalho

export type DadosSessao = { sub: string; nome: string; email: string; perfil: string };

function chave(): Uint8Array {
  // Na demonstração (sem FONTE_DADOS=gcp) há uma chave fixa, para rodar sem configurar nada.
  const demo = (process.env.FONTE_DADOS || "demo") !== "gcp";
  const s = process.env.AUTH_SECRET || (demo ? "chave-da-demonstracao-nao-use-em-producao" : "");
  if (!s || s.length < 32) throw new Error("AUTH_SECRET ausente ou curto (mínimo 32 caracteres).");
  return new TextEncoder().encode(s);
}

export async function assinarSessao(d: DadosSessao): Promise<string> {
  return new SignJWT({ nome: d.nome, email: d.email, perfil: d.perfil })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(d.sub)
    .setIssuedAt()
    .setExpirationTime(`${DURACAO_SESSAO_S}s`)
    .sign(chave());
}

export async function lerSessao(token: string | undefined): Promise<DadosSessao | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, chave(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    return {
      sub: payload.sub,
      nome: String(payload.nome ?? ""),
      email: String(payload.email ?? ""),
      perfil: String(payload.perfil ?? payload.papel ?? ""),
    };
  } catch {
    return null;
  }
}
