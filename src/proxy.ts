// Proxy (antigo middleware) do Next 16: barra quem não tem sessão válida antes de renderizar qualquer página.
// A checagem de permissão fina fica nas páginas (exigirPermissao), que também releem o usuário.
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, lerSessao } from "@/lib/auth/token";

const PUBLICAS = ["/login"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const publica = PUBLICAS.some((p) => pathname === p || pathname.startsWith(p + "/"));
  const sessao = await lerSessao(req.cookies.get(COOKIE_SESSAO)?.value);

  if (!sessao && !publica) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname !== "/" ? `?voltar=${encodeURIComponent(pathname + req.nextUrl.search)}` : "";
    return NextResponse.redirect(url);
  }
  if (sessao && pathname === "/login") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  // Tudo menos arquivos estáticos do Next e da pasta public.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/).*)"],
};
