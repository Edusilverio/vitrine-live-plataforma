import "server-only";
import * as fs from "@/lib/gcp/firestore";
import { linhaHistorico, lerHistorico, type Historico } from "@/lib/auth/perfis";
import { esquecerAgenda, instante, REGRAS } from "@/lib/dados/agenda";
import { listarFeriados } from "@/lib/dados/estudios";
import { notificar } from "@/lib/dados/notificacoes";

// Solicitações (fase 4, 16/12/2026), regras do sistema anterior da operação:
//   solicitacoes/{id}  pedido de nova live, alteração ou cancelamento de uma live da agenda.
// Enquanto está em aberto (Pendente ou Contraproposta) e no prazo, o pedido de nova live ou de alteração
// pré-reserva o horário: ninguém mais marca nada ali. O prazo de resposta é de 24 horas úteis (seg. a sex.,
// 9h–18h, sem feriados), e nunca passa de 48 h antes da live. Vencido, o pedido expira sozinho.

export const SLA = { horasUteis: 24, inicioMin: 9 * 60, fimMin: 18 * 60, dias: [1, 2, 3, 4, 5], urgenteH: 8 };
export type TipoSol = "NOVA_LIVE" | "ALTERACAO" | "CANCELAMENTO";
export const NOME_TIPO_SOL: Record<TipoSol, string> = { NOVA_LIVE: "Nova live", ALTERACAO: "Alteração", CANCELAMENTO: "Cancelamento" };
export const STATUS_SOL = ["Pendente", "Contraproposta", "Em negociação", "Aprovada", "Recusada", "Retirada", "Expirada"] as const;
export type StatusSol = (typeof STATUS_SOL)[number];
export const ABERTAS: StatusSol[] = ["Pendente", "Contraproposta", "Em negociação"];

export type Solicitacao = {
  id: string; tipo: TipoSol; status: StatusSol; solicitante: string; solicitanteNome: string;
  liveId: string; marcaId: string; estudioId: string; data: string; inicio: string; fim: string;
  plataformas: string[]; accountManager: string; observacoes: string; justificativa: string;
  /** Horário da live quando o pedido foi feito (alteração e cancelamento). */
  anterior: { estudioId: string; data: string; inicio: string; fim: string } | null;
  versaoLive: string; contraproposta: string; responsavel: string; responsavelNome: string; motivoDecisao: string;
  vencimento: Date | null; criadoEm: Date | null; atualizadoEm: Date | null; decididoEm: Date | null; versao: number;
  historico: Historico[];
};

const txt = (v: fs.Valor | undefined) => (typeof v === "string" ? v : v == null ? "" : String(v));
const data = (v: fs.Valor | undefined) => (v instanceof Date ? v : null);
function deSol(d: fs.Documento & { _id: string }): Solicitacao {
  let anterior: Solicitacao["anterior"] = null;
  try { anterior = d.anterior ? JSON.parse(txt(d.anterior)) : null; } catch { anterior = null; }
  return {
    id: d._id, tipo: (["NOVA_LIVE", "ALTERACAO", "CANCELAMENTO"].includes(txt(d.tipo)) ? d.tipo : "NOVA_LIVE") as TipoSol,
    status: ((STATUS_SOL as readonly string[]).includes(txt(d.status)) ? d.status : "Pendente") as StatusSol,
    solicitante: txt(d.solicitante), solicitanteNome: txt(d.solicitanteNome), liveId: txt(d.liveId), marcaId: txt(d.marcaId), estudioId: txt(d.estudioId),
    data: txt(d.data), inicio: txt(d.inicio), fim: txt(d.fim), plataformas: Array.isArray(d.plataformas) ? d.plataformas : [],
    accountManager: txt(d.accountManager), observacoes: txt(d.observacoes), justificativa: txt(d.justificativa), anterior, versaoLive: txt(d.versaoLive),
    contraproposta: txt(d.contraproposta), responsavel: txt(d.responsavel), responsavelNome: txt(d.responsavelNome), motivoDecisao: txt(d.motivoDecisao),
    vencimento: data(d.vencimento), criadoEm: data(d.criadoEm), atualizadoEm: data(d.atualizadoEm), decididoEm: data(d.decididoEm),
    versao: Number(d.versao) || 1, historico: lerHistorico(d.historico),
  };
}

// ---------- prazo em horas úteis ----------
type Calendario = { feriados: Set<string> };
async function calendario(): Promise<Calendario> {
  return { feriados: new Set((await listarFeriados()).filter((f) => f.ativo).map((f) => f.data)) };
}
const diaSP = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 10);
const inicioDoDia = (dia: string) => Date.parse(`${dia}T00:00:00-03:00`);
const util = (dia: string, c: Calendario) => SLA.dias.includes(new Date(dia + "T12:00:00Z").getUTCDay()) && !c.feriados.has(dia);

/** Prazo de resposta: 24 h úteis a partir de agora, limitado a 48 h antes da live. null = já não dá tempo. */
function prazo(agora: number, inicioLive: number, c: Calendario): Date | null {
  const limite = inicioLive - REGRAS.antecedenciaH * 3_600_000;
  if (limite <= agora) return null;
  let resta = SLA.horasUteis * 3_600_000;
  for (let n = 0, dia = diaSP(agora); n < 400; n++, dia = new Date(Date.parse(dia + "T12:00:00Z") + 86_400_000).toISOString().slice(0, 10)) {
    if (!util(dia, c)) continue;
    const base = inicioDoDia(dia), a = Math.max(agora, base + SLA.inicioMin * 60_000), b = base + SLA.fimMin * 60_000;
    if (a >= limite) return new Date(limite);
    if (b <= a) continue;
    if (resta <= b - a) return new Date(Math.min(limite, a + resta));
    resta -= b - a;
  }
  return new Date(limite);
}
export async function calcularPrazo(inicioLive: number, agora = Date.now()) {
  return prazo(agora, inicioLive, await calendario());
}

/** Minutos úteis entre agora e o prazo (para a prioridade). */
export async function minutosUteis(ate: Date, agora = Date.now()) {
  const c = await calendario();
  let total = 0;
  for (let n = 0, dia = diaSP(agora); n < 400; n++, dia = new Date(Date.parse(dia + "T12:00:00Z") + 86_400_000).toISOString().slice(0, 10)) {
    const base = inicioDoDia(dia);
    if (base >= ate.getTime()) break;
    if (util(dia, c)) total += Math.max(0, Math.min(ate.getTime(), base + SLA.fimMin * 60_000) - Math.max(agora, base + SLA.inicioMin * 60_000));
  }
  return Math.round(total / 60_000);
}

// ---------- leitura ----------
const CACHE_MS = 15_000;
const g = globalThis as typeof globalThis & { __vlSol?: { expira: number; valor: Promise<Solicitacao[]> } };
export const esquecerSolicitacoes = () => { g.__vlSol = undefined; };

/** Todas as solicitações (a coleção é pequena). As vencidas em aberto viram "Expirada" aqui mesmo. */
export function listarSolicitacoes(): Promise<Solicitacao[]> {
  const agora = Date.now();
  if (g.__vlSol && g.__vlSol.expira > agora) return g.__vlSol.valor;
  const valor = (async () => {
    const lista = (await fs.listar("solicitacoes")).map(deSol);
    const vencidas = lista.filter((s) => ABERTAS.includes(s.status) && s.vencimento && s.vencimento.getTime() <= agora);
    for (const s of vencidas) {
      try {
        const doc = await fs.obter("solicitacoes", s.id);
        await fs.atualizar("solicitacoes", s.id, { status: "Expirada", motivoDecisao: "Prazo de resposta vencido", atualizadoEm: new Date(), decididoEm: new Date(), versao: s.versao + 1,
          historico: linhaHistorico(doc?.historico, "sistema", [`Status: ${s.status} → Expirada (prazo de resposta vencido)`]) });
        s.status = "Expirada"; s.motivoDecisao = "Prazo de resposta vencido"; s.versao += 1;
        await notificar([s.solicitante], { titulo: "Solicitação expirada", texto: `${NOME_TIPO_SOL[s.tipo]} de ${br(s.data)} ${s.inicio}: o prazo de resposta venceu.`, link: `/agenda/solicitacoes/${s.id}` });
      } catch (e) { console.error("expirar solicitação", s.id, e); }
    }
    if (vencidas.length) esquecerAgenda();
    return lista.sort((a, b) => (b.criadoEm?.getTime() ?? 0) - (a.criadoEm?.getTime() ?? 0));
  })();
  g.__vlSol = { expira: agora + CACHE_MS, valor };
  valor.catch(() => { g.__vlSol = undefined; });
  return valor;
}
/** Leitura fresca (para decidir sem usar dado em cache); passa antes pela expiração. */
export async function obterSolicitacao(id: string) {
  await listarSolicitacoes();
  const d = await fs.obter("solicitacoes", id);
  return d ? deSol(d) : null;
}

export async function gravarSolicitacao(id: string, dados: fs.Documento, por: string, mudancas: string[], novo: boolean) {
  const atual = novo ? null : await fs.obter("solicitacoes", id);
  const campos: fs.Documento = { ...dados, atualizadoEm: new Date(), versao: novo ? 1 : (Number(atual?.versao) || 1) + 1, historico: linhaHistorico(atual?.historico, por, mudancas) };
  if (novo) await fs.criar("solicitacoes", id, { ...campos, criadoEm: new Date() });
  else await fs.atualizar("solicitacoes", id, campos);
  esquecerSolicitacoes();
  esquecerAgenda();
}

/** O que a pessoa precisa fazer agora: aprovar/responder pedidos de outros, ou responder uma contraproposta. */
export function precisaDeMim(s: Solicitacao, email: string, aprova: boolean) {
  const minha = s.solicitante.toLowerCase() === email.toLowerCase();
  return (aprova && !minha && (s.status === "Pendente" || s.status === "Em negociação")) || (minha && s.status === "Contraproposta");
}

export const br = (d: string) => d.split("-").reverse().join("/");
export const inicioDe = (s: { data: string; inicio: string }) => instante(s.data, s.inicio);
