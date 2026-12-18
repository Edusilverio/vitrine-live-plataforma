import { NextResponse, type NextRequest } from "next/server";
import { usuarioAtual } from "@/lib/auth/sessao";
import { COOKIE_OAUTH, ESCOPO_DRIVE, iniciar, urlRetorno } from "@/lib/auth/google";

// Manda para o Google pedir a permissão de criar arquivos no Drive; a volta cai em /login/google/retorno.
export async function GET(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = process.env.NODE_ENV === "production" ? "https" : (req.headers.get("x-forwarded-proto") ?? "http");
  const u = await usuarioAtual();
  if (!u) return NextResponse.redirect(`${proto}://${host}/login`);
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const { url, guardar } = iniciar(urlRetorno(host, proto), { escopo: ESCOPO_DRIVE, email: u.email });
  const res = NextResponse.redirect(url);
  res.cookies.set(COOKIE_OAUTH, Buffer.from(JSON.stringify({ ...guardar, tipo: "sheets", id })).toString("base64url"), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/login/google", maxAge: 600,
  });
  return res;
}
