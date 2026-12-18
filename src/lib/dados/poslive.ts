import "server-only";
import * as fs from "@/lib/gcp/firestore";
import { lerHistorico, linhaHistorico, type Historico } from "@/lib/auth/perfis";
import { faixa, hojeSP, instante, lerPeriodo, somarDias, type ItemAgenda } from "@/lib/dados/agenda";

// Pós-live (fase 5, 16/12/2026). Depois que a live acontece, a equipe registra como foi:
//   feedbacks/{liveId}   um por live: horário e equipe reais, avaliações, aprendizados (Rascunho → Concluído)
//   ocorrencias/{id}     problemas da live (também das canceladas), com a ação pendente e quem cuida dela
//   comentarios/{id}     comentários na ficha da live (editar/excluir o próprio por alguns minutos)
// Prazos: feedback até 24 h depois do fim da live; ação pendente até o fim do dia do prazo.

export const PRAZO_FEEDBACK_H = 24;
export const PRAZO_COMENTARIO_MIN = 5;
/** Os atrasos de feedback só contam para lives a partir daqui (as anteriores podem ser preenchidas, sem alerta). */
/** Alertas de atraso de cada pessoa: lives que terminaram a partir de 48 h antes da criação da conta dela. */
export const ALERTAS_ANTES_DA_CONTA_H = 48;
const JANELA_ALERTAS_DIAS = 90;
/** Dia em que o pós-live começou na plataforma: lives anteriores não têm feedback. */
export const LANCAMENTO_POSLIVE = "2026-12-16";
export function inicioAlertas(u: { contaCriadaEm: number | null }) {
  const piso = Date.now() - JANELA_ALERTAS_DIAS * 86_400_000;
  // Conta de emergência (sem data de criação): conta a partir do lançamento do pós-live.
  const criada = u.contaCriadaEm ?? instante(LANCAMENTO_POSLIVE, "00:00");
  return Math.max(piso, criada - ALERTAS_ANTES_DA_CONTA_H * 3_600_000);
}
/** Data (AAAA-MM-DD, São Paulo) de um instante. */
export const diaSP = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 10);

export const AVALIACOES = ["Ótima", "Boa", "Regular", "Ruim"] as const;
export const ENGAJAMENTO = ["Alto", "Médio", "Baixo"] as const;
export const IMPACTOS = ["Sem impacto na transmissão", "Comprometimento da qualidade", "Atraso no início", "Interrupção da live", "Encerramento antecipado", "Impossibilidade de realização"] as const;
export const SITUACOES = ["Resolvido", "Parcialmente resolvido", "Pendente"] as const;
export const ABERTAS_OC = ["Parcialmente resolvido", "Pendente"];
/** Catálogo inicial; depois da primeira edição vale o cadastro (config/tipos_ocorrencia). */
export const TIPOS_PADRAO: Record<string, string[]> = Object.fromEntries(Object.entries({
  Técnica: ["Problema de conexão", "Áudio", "Imagem", "Iluminação", "Equipamento", "Software de transmissão"],
  Operacional: ["Atraso", "Montagem de cenário", "Produtos indisponíveis", "Roteiro ou briefing", "Logística"],
  Comercial: ["Preço incorreto", "Oferta indisponível", "Estoque", "Cupom ou promoção"],
  Plataforma: ["Instabilidade", "Violação de política", "Restrição de conta", "Falha de funcionalidade"],
  Cliente: ["Mudança de escopo", "Interferência na execução", "Informações incorretas", "Atraso no envio de materiais"],
  Equipe: ["Ausência", "Atraso", "Falha de comunicação", "Falha de execução"],
}).map(([c, ts]) => [c, [...ts, "Outros"]]));

/** Equipe real: campo do feedback, nome, função no cadastro da equipe e o campo planejado na live. */
export const EQUIPE_REAL = [
  ["accountManagerReal", "Account manager", "ACCOUNT_MANAGER", "accountManager"],
  ["responsavelOperacoesReal", "Responsável de operações", "RESPONSAVEL_OPERACOES", null],
  ["liveSellerReal", "Live seller", "LIVE_SELLER", "liveSeller"],
  ["especialistaReal", "Especialista", "ESPECIALISTA", "especialista"],
  ["moderadorReal", "Moderador", "MODERADOR", "moderador"],
  ["tecnicoAVReal", "Técnico de AV", "TECNICO_AV", "tecnicoAV"],
] as const;
export const TEXTOS_FEEDBACK = [
  ["produtosDestaque", "Produtos de destaque"], ["ofertasDestaque", "Ofertas de destaque"], ["duvidasConsumidores", "Dúvidas dos consumidores"],
  ["pontosPositivos", "Pontos positivos"], ["oportunidadesMelhoria", "Oportunidades de melhoria"], ["pendencias", "Pendências para a próxima live"],
] as const;
export const NOTAS_FEEDBACK = [
  ["avaliacaoGeral", "Avaliação geral", AVALIACOES], ["avaliacaoHost", "Avaliação do live seller", AVALIACOES],
  ["qualidadeTecnica", "Qualidade técnica", AVALIACOES], ["engajamento", "Engajamento", ENGAJAMENTO],
] as const;

type CampoTexto = (typeof EQUIPE_REAL)[number][0] | (typeof TEXTOS_FEEDBACK)[number][0] | (typeof NOTAS_FEEDBACK)[number][0];
export type Feedback = Record<CampoTexto, string> & {
  liveId: string; data: string; estudioId: string; status: "Rascunho" | "Concluído"; inicioReal: string; fimReal: string;
  preenchidoPor: string; concluidoEm: Date | null; atualizadoEm: Date | null; atualizadoPor: string; historico: Historico[];
};
export type Ocorrencia = {
  id: string; liveId: string; data: string; estudioId: string; categoria: string; tipo: string; impacto: string; minutosPerdidos: number;
  descricao: string; acaoRealizada: string; situacao: string; acaoPendente: string; responsavel: string; responsavelNome: string; prazo: string;
  registradoPor: string; criadoEm: Date | null; atualizadoEm: Date | null; historico: Historico[];
};
export type Comentario = {
  id: string; liveId: string; autor: string; autorNome: string; texto: string; criadoEm: Date | null; atualizadoEm: Date | null; excluido: boolean;
};

const txt = (v: fs.Valor | undefined) => (typeof v === "string" ? v : v == null ? "" : String(v));
const data = (v: fs.Valor | undefined) => (v instanceof Date ? v : null);

function deFeedback(d: fs.Documento & { _id: string }): Feedback {
  const f = { liveId: d._id, data: txt(d.data), estudioId: txt(d.estudioId), status: d.status === "Concluído" ? "Concluído" : "Rascunho",
    inicioReal: txt(d.inicioReal), fimReal: txt(d.fimReal), preenchidoPor: txt(d.preenchidoPor), concluidoEm: data(d.concluidoEm),
    atualizadoEm: data(d.atualizadoEm), atualizadoPor: txt(d.atualizadoPor), historico: lerHistorico(d.historico) } as Feedback;
  for (const [k] of [...EQUIPE_REAL, ...TEXTOS_FEEDBACK, ...NOTAS_FEEDBACK]) f[k] = txt(d[k]);
  return f;
}
const deOcorrencia = (d: fs.Documento & { _id: string }): Ocorrencia => ({
  id: d._id, liveId: txt(d.liveId), data: txt(d.data), estudioId: txt(d.estudioId), categoria: txt(d.categoria), tipo: txt(d.tipo), impacto: txt(d.impacto),
  minutosPerdidos: typeof d.minutosPerdidos === "number" ? d.minutosPerdidos : 0, descricao: txt(d.descricao), acaoRealizada: txt(d.acaoRealizada),
  situacao: txt(d.situacao), acaoPendente: txt(d.acaoPendente), responsavel: txt(d.responsavel), responsavelNome: txt(d.responsavelNome), prazo: txt(d.prazo),
  registradoPor: txt(d.registradoPor), criadoEm: data(d.criadoEm), atualizadoEm: data(d.atualizadoEm), historico: lerHistorico(d.historico),
});
const deComentario = (d: fs.Documento & { _id: string }): Comentario => ({
  id: d._id, liveId: txt(d.liveId), autor: txt(d.autor), autorNome: txt(d.autorNome), texto: txt(d.texto), criadoEm: data(d.criadoEm), atualizadoEm: data(d.atualizadoEm),
  excluido: d.excluidoEm instanceof Date,
});

// ---------- prazos ----------
/** Fim da live (ms), contando a virada da meia-noite. */
export function fimDaLive(x: { data: string; inicio: string; fim: string }) {
  const fx = faixa(x);
  return fx ? instante(x.data, x.inicio) + (fx.f - fx.i) * 60_000 : instante(x.data, x.inicio);
}
export const prazoFeedback = (x: { data: string; inicio: string; fim: string }) => fimDaLive(x) + PRAZO_FEEDBACK_H * 3_600_000;
/** Prazo da ação pendente: até o fim do dia (São Paulo). */
export const prazoPendencia = (dia: string) => instante(somarDias(dia, 1), "00:00");

export type SituacaoPos = "Não se aplica" | "Falta registrar a realização" | "Aguardando feedback" | "Rascunho" | "Concluído";
/** Em que pé está o pós-live de uma live (e se o feedback está atrasado). */
export function situacao(x: ItemAgenda, f: Feedback | undefined, agora: number, desde: number): { s: SituacaoPos; atrasado: boolean; prazo: number } {
  const prazo = prazoFeedback(x);
  if (x.status === "Cancelada") return { s: "Não se aplica", atrasado: false, prazo };
  if (x.status !== "Realizada") return { s: "Falta registrar a realização", atrasado: false, prazo };
  const s: SituacaoPos = f?.status === "Concluído" ? "Concluído" : f ? "Rascunho" : "Aguardando feedback";
  return { s, atrasado: s !== "Concluído" && agora >= prazo && fimDaLive(x) >= desde, prazo };
}

// ---------- leitura (cache curto) ----------
const CACHE_MS = 30_000;
type Cache = Map<string, { expira: number; valor: Promise<unknown> }>;
const g = globalThis as typeof globalThis & { __vlCachePos?: Cache };
const cache = (g.__vlCachePos ??= new Map());
function lembrar<T>(chave: string, ler: () => Promise<T>): Promise<T> {
  const agora = Date.now();
  const hit = cache.get(chave);
  if (hit && hit.expira > agora) return hit.valor as Promise<T>;
  const valor = ler();
  cache.set(chave, { expira: agora + CACHE_MS, valor });
  valor.catch(() => cache.delete(chave));
  return valor;
}
export const esquecerPosLive = () => cache.clear();

// ---------- catálogo de ocorrências (editável por root e admin) ----------
export type TipoOcorrencia = { categoria: string; tipo: string; ativo: boolean };
/** Todos os tipos (ativos e desativados). Nunca se apaga um tipo: desativado some das opções, mas fica nas ocorrências antigas. */
export function listarTiposOcorrencia(): Promise<TipoOcorrencia[]> {
  return lembrar("tipos", async () => {
    const d = await fs.obter("config", "tipos_ocorrencia");
    if (d && Array.isArray(d.itens)) return d.itens.flatMap((s) => { try { const j = JSON.parse(s) as TipoOcorrencia; return j.categoria && j.tipo ? [{ categoria: j.categoria, tipo: j.tipo, ativo: j.ativo !== false }] : []; } catch { return []; } });
    return Object.entries(TIPOS_PADRAO).flatMap(([categoria, ts]) => ts.map((tipo) => ({ categoria, tipo, ativo: true })));
  });
}
/** Categoria → tipos ativos (o que os formulários oferecem). */
export async function tiposAtivos(): Promise<Record<string, string[]>> {
  const r: Record<string, string[]> = {};
  for (const t of await listarTiposOcorrencia()) if (t.ativo) (r[t.categoria] ??= []).push(t.tipo);
  return r;
}
export async function gravarTiposOcorrencia(itens: TipoOcorrencia[], por: string, mudancas: string[]) {
  const atual = await fs.obter("config", "tipos_ocorrencia");
  const dados = { itens: itens.map((t) => JSON.stringify(t)), atualizadoEm: new Date(), atualizadoPor: por, historico: linhaHistorico(atual?.historico, por, mudancas) };
  if (atual) await fs.atualizar("config", "tipos_ocorrencia", dados); else await fs.criar("config", "tipos_ocorrencia", dados);
  esquecerPosLive();
}
export async function historicoTipos(): Promise<Historico[]> {
  return lerHistorico((await fs.obter("config", "tipos_ocorrencia"))?.historico);
}

/** Feedbacks e ocorrências das lives de `de` a `ate` (pela data da live). */
export function lerPosLive(de: string, ate: string): Promise<{ feedbacks: Map<string, Feedback>; ocorrencias: Ocorrencia[] }> {
  return lembrar(`p|${de}|${ate}`, async () => {
    const [f, o] = await Promise.all([fs.intervalo("feedbacks", "data", de, ate), fs.intervalo("ocorrencias", "data", de, ate)]);
    return { feedbacks: new Map(f.map((d) => [d._id, deFeedback(d)])), ocorrencias: o.map(deOcorrencia).sort((a, b) => (a.criadoEm?.getTime() ?? 0) - (b.criadoEm?.getTime() ?? 0)) };
  });
}
/** Ocorrências com ação ainda em aberto (qualquer data). */
export function ocorrenciasAbertas(): Promise<Ocorrencia[]> {
  return lembrar("abertas", async () => (await fs.intervalo("ocorrencias", "situacao", ABERTAS_OC[0], ABERTAS_OC[1])).map(deOcorrencia));
}
export async function obterFeedback(liveId: string) {
  const d = await fs.obter("feedbacks", liveId);
  return d ? deFeedback(d) : null;
}
export async function ocorrenciasDa(liveId: string) {
  return (await fs.intervalo("ocorrencias", "liveId", liveId, liveId)).map(deOcorrencia).sort((a, b) => (a.criadoEm?.getTime() ?? 0) - (b.criadoEm?.getTime() ?? 0));
}
export async function obterOcorrencia(id: string) {
  const d = await fs.obter("ocorrencias", id);
  return d ? deOcorrencia(d) : null;
}
export async function comentariosDa(liveId: string) {
  return (await fs.intervalo("comentarios", "liveId", liveId, liveId)).map(deComentario).filter((c) => !c.excluido)
    .sort((a, b) => (a.criadoEm?.getTime() ?? 0) - (b.criadoEm?.getTime() ?? 0));
}
export async function obterComentario(id: string) {
  const d = await fs.obter("comentarios", id);
  return d ? { c: deComentario(d), bruto: d } : null;
}

// ---------- gravação ----------
export async function gravar(colecao: "feedbacks" | "ocorrencias" | "comentarios", id: string, dados: fs.Documento, por: string, mudancas: string[], novo: boolean) {
  const atual = novo ? null : await fs.obter(colecao, id);
  const campos: fs.Documento = { ...dados, atualizadoEm: new Date(), atualizadoPor: por, historico: linhaHistorico(atual?.historico, por, mudancas) };
  if (novo) await fs.criar(colecao, id, { ...campos, criadoEm: new Date() });
  else await fs.atualizar(colecao, id, campos);
  esquecerPosLive();
}

// ---------- pendências (central e sininho) ----------
/** Lives com feedback atrasado nos estúdios que a pessoa cuida (desde o início dos alertas dela, até 90 dias). */
export async function feedbacksAtrasados(cuida: (estudioId: string) => boolean, desde: number) {
  const hoje = hojeSP();
  const de = diaSP(desde);
  if (de > hoje) return [];
  const [{ itens }, { feedbacks }] = await Promise.all([lerPeriodo(de, hoje), lerPosLive(de, hoje)]);
  const agora = Date.now();
  return itens.filter((x) => x.tipo === "LIVE" && x.data >= de && x.data <= hoje && cuida(x.estudioId))
    .map((x) => ({ x, ...situacao(x, feedbacks.get(x.id), agora, desde) })).filter((r) => r.atrasado).sort((a, b) => a.prazo - b.prazo);
}
