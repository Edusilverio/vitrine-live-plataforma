import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_OAUTH, ESCOPO_DRIVE, concluir, urlRetorno } from "@/lib/auth/google";
import { usuarioAtual } from "@/lib/auth/sessao";
import { apagarExportacao, lerExportacao } from "@/lib/exportacoes";
import { criarNoDrive } from "@/lib/gcp/drive";
import { assinarSessao, COOKIE_SESSAO, DURACAO_SESSAO_S } from "@/lib/auth/token";
import { entrarComGoogle } from "@/lib/auth/usuarios";

// Retorno do Google: confere o estado, valida o id_token e abre a sessão se o e-mail estiver cadastrado.
function destinoSeguro(s: unknown): string {
  return typeof s === "string" && s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : "/";
}

export async function GET(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = process.env.NODE_ENV === "production" ? "https" : (req.headers.get("x-forwarded-proto") ?? "http");
  const base = `${proto}://${host}`;
  const erro = (codigo: string, extra = "") => {
    const res = NextResponse.redirect(`${base}/login?erro=${codigo}${extra}`);
    res.cookies.delete({ name: COOKIE_OAUTH, path: "/login/google" });
    return res;
  };

  let token = "";
  let guardado: { estado: string; nonce: string; verificador: string; voltar: string; tipo?: "sheets"; id?: string };
  try {
    guardado = JSON.parse(Buffer.from(req.cookies.get(COOKIE_OAUTH)?.value ?? "", "base64url").toString("utf8"));
  } catch {
    return erro("google_expirou");
  }
  const sp = req.nextUrl.searchParams;

  // Exportação para o Google Sheets ou Apresentações (mesmo endereço de retorno do login, com outro escopo).
  if (guardado?.tipo === "sheets") {
    const falha = (motivo: string) => {
      const res = NextResponse.redirect(`${base}/exportar/erro?motivo=${motivo}`);
      res.cookies.delete({ name: COOKIE_OAUTH, path: "/login/google" });
      return res;
    };
    if (sp.get("error")) return falha("cancelado");
    if (!guardado.estado || sp.get("state") !== guardado.estado || !sp.get("code")) return falha("expirou");
    const u = await usuarioAtual();
    if (!u) return falha("sessao");
    try {
      const exp = await lerExportacao(guardado.id ?? "", u.id);
      if (!exp) return falha("expirou");
      const r = await concluir(sp.get("code")!, urlRetorno(host, proto), guardado);
      if (!r.accessToken || !r.escopos.includes(ESCOPO_DRIVE)) return falha("sem_permissao");
      const link = await criarNoDrive(r.accessToken, exp.nome, exp.arquivo, exp.formato);
      await apagarExportacao(guardado.id!);
      const res = NextResponse.redirect(link);
      res.cookies.delete({ name: COOKIE_OAUTH, path: "/login/google" });
      return res;
    } catch (e) {
      console.error("exportar sheets:", e);
      return falha("falhou");
    }
  }

  if (sp.get("error")) return erro("google_cancelado");
  if (!guardado?.estado || sp.get("state") !== guardado.estado || !sp.get("code")) return erro("google_expirou");

  try {
    const r = await concluir(sp.get("code")!, urlRetorno(host, proto), guardado);
    if (r.foraDoDominio) return erro("google_dominio");
    const u = await entrarComGoogle(r.email);
    if (!u) return erro("google_sem_cadastro", `&email=${encodeURIComponent(r.email)}`);
    if ("feriasAte" in u) return erro("google_ferias", `&ate=${u.feriasAte}`);
    token = await assinarSessao({ sub: u.id, nome: u.nome, email: u.email, perfil: u.perfil });
  } catch (e) {
    console.error("login google:", e);
    return erro("google_falhou");
  }
  const res = NextResponse.redirect(`${base}${destinoSeguro(guardado.voltar)}`);
  res.cookies.delete({ name: COOKIE_OAUTH, path: "/login/google" });
  // Cookie de sessão gravado direto na resposta (mesmas opções do login por senha).
  res.cookies.set(COOKIE_SESSAO, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DURACAO_SESSAO_S,
  });
  return res;
}
