import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_OAUTH, googleAtivo, iniciar, urlRetorno } from "@/lib/auth/google";

// Início do login com Google: gera estado/nonce/PKCE, guarda num cookie de 10 min e manda para o Google.
export async function GET(req: NextRequest) {
  if (!googleAtivo()) return NextResponse.redirect(new URL("/login?erro=google_off", req.url));
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = process.env.NODE_ENV === "production" ? "https" : (req.headers.get("x-forwarded-proto") ?? "http");
  const voltar = req.nextUrl.searchParams.get("voltar") ?? "/";
  const { url, guardar } = iniciar(urlRetorno(host, proto));

  const res = NextResponse.redirect(url);
  res.cookies.set(COOKIE_OAUTH, Buffer.from(JSON.stringify({ ...guardar, voltar })).toString("base64url"), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/login/google",
    maxAge: 600,
  });
  return res;
}
