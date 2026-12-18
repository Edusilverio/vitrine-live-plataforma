import { NextResponse, type NextRequest } from "next/server";
import { usuarioAtual } from "@/lib/auth/sessao";
import { googleAtivo } from "@/lib/auth/google";
import { podeUsarIA } from "@/lib/ia/acesso";
import { obterRelatorio } from "@/lib/ia/uso";
import { guardarExportacao } from "@/lib/exportacoes";
import { gerarPptx } from "@/lib/pptx";

export const dynamic = "force-dynamic";

const br = (d = "") => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");

/** GET ?id=: baixa o relatório como PowerPoint; com &destino=slides, abre no Google Apresentações (pede a permissão do Drive). */
export async function GET(req: NextRequest) {
  const u = await usuarioAtual();
  if (!u || !podeUsarIA(u)) return NextResponse.json({ erro: "sem acesso" }, { status: 403 });
  const sp = req.nextUrl.searchParams;
  const r = await obterRelatorio(sp.get("id") ?? "", u.email);
  if (!r) return NextResponse.json({ erro: "não encontrado" }, { status: 404 });
  const [de, ate] = r.r.periodo.split("|");
  const titulo = (r.r.titulo || "Relatório").replace(/[\\/:*?"<>|\r\n]+/g, " ").trim().slice(0, 100);
  const pptx = Buffer.from(gerarPptx(r.r.conteudo, r.r.consultas.some((s) => /\bFROM\b/i.test(s)) ? `${titulo} · ${br(de)} a ${br(ate)}` : titulo));

  if (sp.get("destino") === "slides") {
    if (!googleAtivo()) return NextResponse.json({ erro: "Login do Google não configurado." }, { status: 503 });
    const id = await guardarExportacao(u.id, titulo, pptx, "slides");
    if (!id) return NextResponse.json({ erro: "Apresentação grande demais para o Google: baixe o PowerPoint." }, { status: 413 });
    return NextResponse.redirect(new URL(`/exportar/sheets/abrir?id=${id}`, `${req.headers.get("x-forwarded-proto") ?? "https"}://${req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host}`));
  }
  return new NextResponse(new Uint8Array(pptx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": `attachment; filename="relatorio.pptx"; filename*=UTF-8''${encodeURIComponent(titulo)}.pptx`,
      "Cache-Control": "no-store",
    },
  });
}
