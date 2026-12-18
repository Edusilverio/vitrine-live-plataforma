import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";
import { marcarLidas, minhasNotificacoes } from "@/lib/dados/notificacoes";
import { listarSolicitacoes, precisaDeMim } from "@/lib/dados/solicitacoes";
import { feedbacksAtrasados, inicioAlertas, ocorrenciasAbertas, prazoPendencia } from "@/lib/dados/poslive";

export const dynamic = "force-dynamic";

/** Sininho: avisos da pessoa + o que espera por ela (solicitações, feedbacks atrasados, ações pendentes). */
export async function GET() {
  const u = await usuarioAtual();
  if (!u) return NextResponse.json({ erro: "sem sessão" }, { status: 401 });
  const a = u.acessos;
  const agenda = pode(a, "agenda:ver");
  const aprova = pode(a, "solicitacao:aprovar");
  const cuidaPos = agenda && (pode(a, "feedback:preencher") || pode(a, "feedback:editar"));
  const eu = u.email.toLowerCase();
  const [avisos, sols, atrasados, abertas] = await Promise.all([
    minhasNotificacoes(u.email).catch(() => []),
    agenda ? listarSolicitacoes().catch(() => []) : Promise.resolve([]),
    cuidaPos ? feedbacksAtrasados((e) => pode(a, "feedback:preencher", e) || pode(a, "feedback:editar", e), inicioAlertas(u)).catch(() => []) : Promise.resolve([]),
    agenda ? ocorrenciasAbertas().then((os) => os.filter((o) => o.responsavel.toLowerCase() === eu)).catch(() => []) : Promise.resolve([]),
  ]);
  const nSol = sols.filter((s) => precisaDeMim(s, u.email, aprova)).length;
  const agora = Date.now();
  const vencidas = abertas.filter((o) => o.prazo && prazoPendencia(o.prazo) <= agora).length;
  const itens = [
    nSol && { texto: `${nSol} solicitaç${nSol === 1 ? "ão espera" : "ões esperam"} por você`, link: "/agenda/solicitacoes?f=acao" },
    atrasados.length && { texto: `${atrasados.length} feedback${atrasados.length === 1 ? "" : "s"} de live atrasado${atrasados.length === 1 ? "" : "s"}`, link: atrasados.length === 1 ? `/agenda/poslive/${encodeURIComponent(atrasados[0].x.id)}` : "/agenda/poslive?s=atrasados" },
    abertas.length && { texto: `${abertas.length} aç${abertas.length === 1 ? "ão pendente" : "ões pendentes"} de ocorrência com você${vencidas ? ` (${vencidas} vencida${vencidas === 1 ? "" : "s"})` : ""}`, link: abertas.length === 1 ? `/agenda/poslive/${encodeURIComponent(abertas[0].liveId)}#oc-${abertas[0].id}` : "/agenda/poslive" },
  ].filter(Boolean) as { texto: string; link: string }[];
  return NextResponse.json({ avisos, naoLidas: avisos.filter((x) => !x.lida).length, pendencias: nSol + atrasados.length + abertas.length, itens }, { headers: { "Cache-Control": "no-store" } });
}

/** Marca todos os avisos como lidos (ao abrir o sininho). */
export async function POST() {
  const u = await usuarioAtual();
  if (!u) return NextResponse.json({ erro: "sem sessão" }, { status: 401 });
  await marcarLidas(u.email);
  return NextResponse.json({ ok: true });
}
