import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { createHash, randomBytes } from "node:crypto";

// Login com Google (OAuth 2.0 / OpenID Connect, fluxo de código com PKCE), sem biblioteca extra.
// O app OAuth é "Interno" no GCP: só contas do Workspace da Vitrine Live conseguem autorizar.

const CLIENT_ID = () => process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
/** Aceita só a chave ou o JSON baixado do console ({"web":{"client_secret":...}}). */
function CLIENT_SECRET(): string {
  const v = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  if (!v.startsWith("{")) return v;
  try {
    const j = JSON.parse(v) as { web?: { client_secret?: string }; installed?: { client_secret?: string } };
    return j.web?.client_secret ?? j.installed?.client_secret ?? "";
  } catch {
    return "";
  }
}
export const DOMINIO = () => (process.env.GOOGLE_DOMINIO?.trim() || "vitrinelive.demo").toLowerCase();
export const googleAtivo = () => !!CLIENT_ID() && !!CLIENT_SECRET();

export const COOKIE_OAUTH = "vl_oauth";
const chavesGoogle = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const b64url = (b: Buffer) => b.toString("base64url");

/** Endereço de retorno registrado no cliente OAuth (usa o host público da requisição). */
export function urlRetorno(host: string, proto: string) {
  return `${proto}://${host}/login/google/retorno`;
}

/** Escopo extra para exportar ao Google Sheets: só arquivos criados pela própria plataforma. */
export const ESCOPO_DRIVE = "https://www.googleapis.com/auth/drive.file";

/**
 * Monta o link de autorização e o que precisa ser guardado no cookie temporário.
 * Com `escopo` (ex.: Drive), pede essa permissão a mais; `email` sugere a conta e pula a escolha.
 */
export function iniciar(retorno: string, opcoes: { escopo?: string; email?: string } = {}) {
  const estado = b64url(randomBytes(24));
  const nonce = b64url(randomBytes(24));
  const verificador = b64url(randomBytes(48));
  const desafio = b64url(createHash("sha256").update(verificador).digest());
  const q = new URLSearchParams({
    client_id: CLIENT_ID(),
    redirect_uri: retorno,
    response_type: "code",
    scope: ["openid email profile", opcoes.escopo].filter(Boolean).join(" "),
    state: estado,
    nonce,
    code_challenge: desafio,
    code_challenge_method: "S256",
    hd: DOMINIO(),
    ...(opcoes.email ? { login_hint: opcoes.email } : { prompt: "select_account" }),
  });
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${q}`, guardar: { estado, nonce, verificador } };
}

/** Troca o código pelo id_token e valida assinatura, emissor, público, nonce, e-mail e domínio. */
export async function concluir(codigo: string, retorno: string, guardado: { nonce: string; verificador: string }) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: codigo,
      client_id: CLIENT_ID(),
      client_secret: CLIENT_SECRET(),
      redirect_uri: retorno,
      grant_type: "authorization_code",
      code_verifier: guardado.verificador,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`token ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const { id_token, access_token, scope } = (await r.json()) as { id_token?: string; access_token?: string; scope?: string };
  if (!id_token) throw new Error("sem id_token");

  const { payload } = await jwtVerify(id_token, chavesGoogle, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: CLIENT_ID(),
  });
  if (payload.nonce !== guardado.nonce) throw new Error("nonce diferente");
  const email = String(payload.email ?? "").toLowerCase();
  if (!email || payload.email_verified !== true) throw new Error("e-mail não verificado");
  const extra = { accessToken: access_token ?? "", escopos: (scope ?? "").split(" ") };
  if (payload.hd !== DOMINIO() || !email.endsWith("@" + DOMINIO())) return { email, foraDoDominio: true as const, ...extra };
  return { email, foraDoDominio: false as const, ...extra };
}
