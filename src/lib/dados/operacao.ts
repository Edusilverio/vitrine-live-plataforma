import "server-only";
// Painel da operação, alertas operacionais e performance operacional: as mesmas regras do sistema anterior da operação
// (Indicadores.gs, Alertas.gs e PerformanceOperacional.gs), sobre os dados da agenda e do pós-live da plataforma.
import { disponibilidade, faixa, instante, minutos, somarDias, type Bloqueio, type ItemAgenda, type Reserva } from "@/lib/dados/agenda";
import type { Estudio, Feriado, Marca, Profissional } from "@/lib/dados/estudios";
import { EQUIPE_REAL, LANCAMENTO_POSLIVE, prazoFeedback, type Feedback, type Ocorrencia } from "@/lib/dados/poslive";

// ---------- período (dia, semana de segunda a domingo, mês) ----------
export type TipoPeriodo = "dia" | "semana" | "mes";
export function periodo(tipo: TipoPeriodo, dia: string) {
  if (tipo === "dia") return { de: dia, ate: dia };
  if (tipo === "semana") {
    const dow = (new Date(dia + "T12:00:00Z").getUTCDay() + 6) % 7;
    const de = somarDias(dia, -dow);
    return { de, ate: somarDias(de, 6) };
  }
  const de = dia.slice(0, 8) + "01";
  const prox = new Date(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)), 1)).toISOString().slice(0, 10);
  return { de, ate: somarDias(prox, -1) };
}
export function vizinho(tipo: TipoPeriodo, dia: string, n: number) {
  if (tipo === "dia") return somarDias(dia, n);
  if (tipo === "semana") return somarDias(dia, 7 * n);
  return new Date(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 10);
}
export function diasDe(de: string, ate: string) {
  const out: string[] = [];
  for (let d = de; d <= ate && out.length < 400; d = somarDias(d, 1)) out.push(d);
  return out;
}

// ---------- ocupação (soma dos dias do período, por estúdio) ----------
export type OcupacaoEstudio = { estudio: Estudio; capacidade: number; ocupados: number; livres: number; ocupacao: number | null };
export function ocupacaoPeriodo(estudios: Estudio[], de: string, ate: string, itens: ItemAgenda[], bloqueios: Bloqueio[], feriados: Feriado[], reservas: Reserva[]) {
  const porEstudio: OcupacaoEstudio[] = estudios.filter((e) => e.ativo).map((estudio) => {
    let capacidade = 0, ocupados = 0, livres = 0;
    for (const dia of diasDe(de, ate)) {
      const d = disponibilidade(estudio, dia, itens, bloqueios, feriados, reservas);
      capacidade += d.capacidade; ocupados += d.slotsOcupados; livres += d.slotsLivres;
    }
    return { estudio, capacidade, ocupados, livres, ocupacao: capacidade ? Math.round((100 * ocupados) / capacidade) : null };
  });
  const capacidade = porEstudio.reduce((s, e) => s + e.capacidade, 0), ocupados = porEstudio.reduce((s, e) => s + e.ocupados, 0);
  return {
    capacidade, ocupados, livres: porEstudio.reduce((s, e) => s + e.livres, 0),
    ocupacao: capacidade ? Math.round((100 * ocupados) / capacidade) : null,
    estudios: porEstudio.filter((e) => e.capacidade > 0 || e.ocupados > 0),
  };
}
export const duracaoMin = (x: { inicio: string; fim: string }) => { const f = faixa(x); return f ? f.f - f.i : 0; };

// ---------- alertas operacionais (próximas 72 h) ----------
export const LIMITES_ALERTA_H = { atencao: 72, alta: 48, critico: 24 };
export type Prioridade = "Crítico" | "Prioridade alta" | "Atenção";
export type Alerta = { live: ItemAgenda; horas: number; prioridade: Prioridade; pendencias: string[] };

const normal = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
/** Campo da equipe ainda sem definição: vazio, "-", "?", "a definir", "a confirmar", "pendente", "TBD"... */
export function campoPendente(v: string | undefined) {
  const t = normal(v ?? "");
  if (!t) return true;
  if (["-", "--", "?", "nao definido", "nao definida", "sem equipe", "sem host", "sem live seller"].includes(t)) return true;
  return /a definir|a confirmar|pendente|tbd/.test(t);
}

export function alertasOperacionais(itens: ItemAgenda[], agora = Date.now()): Alerta[] {
  const out: Alerta[] = [];
  for (const live of itens) {
    if (live.tipo !== "LIVE" || live.status === "Cancelada" || live.status === "Realizada" || live.status === "Disponível") continue;
    const ini = instante(live.data, live.inicio);
    if (!Number.isFinite(ini)) continue;
    const horas = (ini - agora) / 3_600_000;
    if (horas < 0 || horas > LIMITES_ALERTA_H.atencao) continue;
    const pendencias: string[] = [];
    if (campoPendente(live.liveSeller)) pendencias.push("Live seller não definido");
    if ([live.especialista, live.moderador, live.tecnicoAV, live.equipeOriginal].every(campoPendente)) pendencias.push("Equipe operacional não definida");
    if (!pendencias.length) continue;
    const prioridade: Prioridade = horas <= LIMITES_ALERTA_H.critico ? "Crítico" : horas <= LIMITES_ALERTA_H.alta ? "Prioridade alta" : "Atenção";
    out.push({ live, horas, prioridade, pendencias });
  }
  return out.sort((a, b) => a.horas - b.horas);
}

// ---------- performance operacional ----------
export const REGRAS_PERFORMANCE = { pontualMin: 5, atrasoLeveMin: 10, prazoFeedbackH: 24, inicioDisciplina: "2027-01-01" };
export type Pontualidade = "Pontual" | "Atraso leve" | "Atraso" | "Sem dados";
export const classificar = (atraso: number): Pontualidade =>
  !Number.isFinite(atraso) ? "Sem dados" : atraso <= REGRAS_PERFORMANCE.pontualMin ? "Pontual" : atraso <= REGRAS_PERFORMANCE.atrasoLeveMin ? "Atraso leve" : "Atraso";
export type ClasseDisciplina = "historico" | "semDados" | "entregueNoPrazo" | "entregueComAtraso" | "pendenteNoPrazo" | "pendenteEmAtraso";
const DISCIPLINA_VAZIA = (): Record<ClasseDisciplina, number> => ({ historico: 0, semDados: 0, entregueNoPrazo: 0, entregueComAtraso: 0, pendenteNoPrazo: 0, pendenteEmAtraso: 0 });
const AVALIACOES = ["Ótima", "Boa", "Regular", "Ruim"];

export type PessoaPerformance = {
  id: string; nome: string; lives: number; minutos: number; livesComHorario: number; funcoes: Record<string, number>; livesPlanejadas: number;
  substituicoesEntrada: number; substituicoesSaida: number; pontualidade: Record<"Pontual" | "Atraso leve" | "Atraso", number>;
  avaliacaoLiveSeller: Record<string, number>; qualidadeTecnica: Record<string, number>; disciplina: Record<ClasseDisciplina, number>;
  taxaCumprimento: number | null; taxaPontualidade: number | null;
};

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : null);
function duracaoReal(inicio: string, fim: string) {
  if (!inicio.trim() || !fim.trim()) return null;
  const a = minutos(inicio), b = minutos(fim);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b || a >= 1440) return null;
  return b < a ? b + 1440 - a : b - a;
}

export function performanceOperacional(p: {
  itens: ItemAgenda[]; feedbacks: Map<string, Feedback>; ocorrencias: Ocorrencia[]; profissionais: Profissional[]; marcas: Marca[];
  de: string; ate: string; estudioId?: string; marcaId?: string; agora?: number;
}) {
  const r = REGRAS_PERFORMANCE, agora = p.agora ?? Date.now();
  const ind = {
    livesRealizadas: 0, minutosPlanejados: 0, minutosEfetivos: 0, feedbacksConcluidos: 0, feedbacksPendentes: 0, feedbacksAtrasados: 0,
    livesComEquipeIdentificada: 0, livesComEquipeCompleta: 0, livesComHorarioReal: 0, livesPontuais: 0, ocorrencias: 0, minutosPerdidos: 0,
    registrosTesteExcluidos: 0, livesSemAtraso: 0, livesComAtrasoLeve: 0, livesComAtraso: 0, livesComPontualidadeAvaliada: 0,
    totalMinutosAtraso: 0, livesComInicioAtrasado: 0, livesAntesDoPosLive: 0,
  };
  const disciplina = DISCIPLINA_VAZIA();
  const equipe = new Map<string, PessoaPerformance>();
  // Profissional pelo nome (ou código) escrito na live / no feedback; nome repetido no cadastro não identifica ninguém.
  const identificar = (v: string | undefined) => {
    const t = normal(v ?? "");
    if (!t) return null;
    const ps = p.profissionais.filter((x) => x.id === v || normal(x.nome) === t);
    return ps.length === 1 ? ps[0] : null;
  };
  const pessoa = (x: Profissional) => {
    if (!equipe.has(x.id)) equipe.set(x.id, {
      id: x.id, nome: x.nome, lives: 0, minutos: 0, livesComHorario: 0, funcoes: {}, livesPlanejadas: 0, substituicoesEntrada: 0, substituicoesSaida: 0,
      pontualidade: { Pontual: 0, "Atraso leve": 0, Atraso: 0 }, avaliacaoLiveSeller: {}, qualidadeTecnica: {}, disciplina: DISCIPLINA_VAZIA(), taxaCumprimento: null, taxaPontualidade: null,
    });
    return equipe.get(x.id)!;
  };
  const contar = (o: Record<string, number>, k: string) => { o[k] = (o[k] ?? 0) + 1; };
  const marcaDe = (x: ItemAgenda) => p.marcas.find((m) => m.id === x.marcaId);

  for (const l of p.itens) {
    if (l.tipo !== "LIVE" || l.status !== "Realizada" || l.data < p.de || l.data > p.ate) continue;
    if (p.estudioId && l.estudioId !== p.estudioId) continue;
    if (p.marcaId && l.marcaId !== p.marcaId) continue;
    if (/\bhomologacao\b|\bteste\b/.test(normal(marcaDe(l)?.nome || l.descricao || ""))) { ind.registrosTesteExcluidos++; continue; }
    ind.livesRealizadas++;
    const planejado = duracaoMin(l) || null;
    ind.minutosPlanejados += planejado ?? 0;
    if (l.data < LANCAMENTO_POSLIVE) ind.livesAntesDoPosLive++;
    const f = p.feedbacks.get(l.id), concluido = f?.status === "Concluído";
    const prazo = planejado ? prazoFeedback(l) : NaN;
    const entrega = concluido && f?.concluidoEm ? f.concluidoEm.getTime() : NaN;
    const classe: ClasseDisciplina = l.data < r.inicioDisciplina ? "historico" : !Number.isFinite(prazo) ? "semDados"
      : concluido ? (!Number.isFinite(entrega) ? "semDados" : entrega <= prazo ? "entregueNoPrazo" : "entregueComAtraso")
      : agora <= prazo ? "pendenteNoPrazo" : "pendenteEmAtraso";
    disciplina[classe]++;
    // Equipe prevista na live, na ordem de EQUIPE_REAL (a live não tem responsável de operações previsto).
    const previstos = EQUIPE_REAL.map(([, , , planejadoCampo]) => (planejadoCampo ? identificar(l[planejadoCampo]) : null));
    for (const x of new Map(previstos.filter((y): y is Profissional => !!y).map((y) => [y.id, y])).values()) pessoa(x).livesPlanejadas++;
    const responsavel = concluido ? identificar(f!.responsavelOperacoesReal) : previstos[1];
    if (responsavel) pessoa(responsavel).disciplina[classe]++;

    if (!concluido) { ind.feedbacksPendentes++; if (Number.isFinite(prazo) && agora > prazo && l.data >= LANCAMENTO_POSLIVE) ind.feedbacksAtrasados++; continue; }
    ind.feedbacksConcluidos++;
    const fb = f!;
    const real = duracaoReal(fb.inicioReal, fb.fimReal);
    const atraso = minutos(fb.inicioReal) - minutos(l.inicio);
    const avaliavel = real !== null && planejado !== null && Number.isFinite(atraso) && Math.abs(atraso) < 720;
    if (real !== null) {
      ind.minutosEfetivos += real; ind.livesComHorarioReal++;
      if (avaliavel) {
        ind.livesComPontualidadeAvaliada++;
        const c = classificar(atraso);
        if (c === "Pontual") { ind.livesSemAtraso++; ind.livesPontuais++; } else if (c === "Atraso leve") { ind.livesComAtrasoLeve++; ind.livesPontuais++; } else ind.livesComAtraso++;
        if (atraso > 0) { ind.totalMinutosAtraso += atraso; ind.livesComInicioAtrasado++; }
      }
    }
    const participantes = new Map<string, { x: Profissional; funcoes: string[] }>();
    let resolvidos = 0;
    for (const [campo, funcao] of EQUIPE_REAL) {
      const v = (fb[campo] ?? "").trim();
      if (!v) continue;
      if (normal(v) === "nao se aplica") { resolvidos++; continue; }
      const x = identificar(v);
      if (!x) continue;
      resolvidos++;
      if (!participantes.has(x.id)) participantes.set(x.id, { x, funcoes: [] });
      participantes.get(x.id)!.funcoes.push(funcao);
    }
    if (participantes.size) ind.livesComEquipeIdentificada++;
    if (resolvidos === EQUIPE_REAL.length && participantes.size) ind.livesComEquipeCompleta++;
    const entradas = new Set<string>(), saidas = new Set<string>();
    EQUIPE_REAL.forEach(([campo], i) => { const antes = previstos[i], depois = identificar(fb[campo]); if (antes && depois && antes.id !== depois.id) { entradas.add(depois.id); saidas.add(antes.id); } });
    for (const id of entradas) { const x = p.profissionais.find((y) => y.id === id); if (x) pessoa(x).substituicoesEntrada++; }
    for (const id of saidas) { const x = p.profissionais.find((y) => y.id === id); if (x) pessoa(x).substituicoesSaida++; }
    for (const { x, funcoes } of participantes.values()) {
      const ps = pessoa(x);
      ps.lives++;
      if (real !== null) { ps.minutos += real; ps.livesComHorario++; }
      for (const fn of funcoes) contar(ps.funcoes, fn);
      if (avaliavel) { const c = classificar(atraso); if (c !== "Sem dados") ps.pontualidade[c]++; }
      if (funcoes.includes("Live seller") && AVALIACOES.includes(fb.avaliacaoHost)) contar(ps.avaliacaoLiveSeller, fb.avaliacaoHost);
      if (funcoes.includes("Técnico de AV") && AVALIACOES.includes(fb.qualidadeTecnica)) contar(ps.qualidadeTecnica, fb.qualidadeTecnica);
    }
    const os = p.ocorrencias.filter((o) => o.liveId === l.id);
    ind.ocorrencias += os.length;
    for (const o of os) if (Number.isFinite(o.minutosPerdidos) && o.minutosPerdidos >= 0) ind.minutosPerdidos += o.minutosPerdidos;
  }
  const taxas = {
    taxaFeedback: pct(ind.feedbacksConcluidos, ind.livesRealizadas),
    pontualidade: pct(ind.livesPontuais, ind.livesComPontualidadeAvaliada),
    mediaMinutosAtraso: ind.livesComInicioAtrasado ? Math.round(ind.totalMinutosAtraso / ind.livesComInicioAtrasado) : ind.livesComPontualidadeAvaliada ? 0 : null,
    coberturaEquipe: pct(ind.livesComEquipeIdentificada, ind.livesRealizadas),
  };
  const d = disciplina;
  const resumoDisciplina = { ...d, totalObrigatorio: ind.livesRealizadas - d.historico, taxaCumprimento: pct(d.entregueNoPrazo, d.entregueNoPrazo + d.entregueComAtraso + d.pendenteEmAtraso) };
  for (const x of equipe.values()) {
    const q = x.disciplina, t = x.pontualidade;
    x.taxaCumprimento = pct(q.entregueNoPrazo, q.entregueNoPrazo + q.entregueComAtraso + q.pendenteEmAtraso);
    x.taxaPontualidade = pct(t.Pontual + t["Atraso leve"], t.Pontual + t["Atraso leve"] + t.Atraso);
  }
  return { indicadores: { ...ind, ...taxas }, disciplina: resumoDisciplina, profissionais: [...equipe.values()].sort((a, b) => b.minutos - a.minutos || b.lives - a.lives) };
}
