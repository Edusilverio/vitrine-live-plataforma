import { NextResponse, type NextRequest } from "next/server";
import { usuarioAtual } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";
import { googleAtivo } from "@/lib/auth/google";
import { guardarExportacao } from "@/lib/exportacoes";

// Recebe o .xlsx gerado no navegador e devolve o endereço que pede a autorização do Google e cria a planilha.
const LIMITE_BYTES = 15 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const u = await usuarioAtual();
  if (!u || u.trocarSenha) return NextResponse.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });
  if (!pode(u.acessos, "dados:exportar")) return NextResponse.json({ erro: "Seu acesso não inclui exportar relatórios." }, { status: 403 });
  if (!googleAtivo()) return NextResponse.json({ erro: "Login do Google não configurado." }, { status: 503 });
  const corpo = Buffer.from(await req.arrayBuffer());
  if (!corpo.length || corpo.length > LIMITE_BYTES || corpo.subarray(0, 2).toString() !== "PK") {
    return NextResponse.json({ erro: "Planilha inválida." }, { status: 400 });
  }
  let nome = "Vitrine Live";
  try { nome = decodeURIComponent(req.headers.get("x-nome") ?? "") || nome; } catch {}
  const id = await guardarExportacao(u.id, nome, corpo);
  if (!id) return NextResponse.json({ erro: "Planilha grande demais para o Google Sheets: use o botão Excel." }, { status: 413 });
  return NextResponse.json({ url: `/exportar/sheets/abrir?id=${id}` });
}
