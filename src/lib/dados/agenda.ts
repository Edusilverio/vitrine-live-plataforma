import "server-only";
import * as fs from "@/lib/gcp/firestore";
import { linhaHistorico, lerHistorico, type Historico } from "@/lib/auth/perfis";
import type { Estudio, Feriado } from "@/lib/dados/estudios";

// Agenda da operação (fase 2, 15/12/2026). Regras vindas do sistema anterior da operação:
//   agenda/{id}     live, slot oferecido (SLOT) ou compromisso do estúdio (COMPROMISSO)
//   bloqueios/{id}  horário fechado de um estúdio
// Datas em AAAA-MM-DD e horas HH:MM no horário de São Paulo; fim menor que o início = passa da meia-noite.
// Num estúdio as lives nunca se sobrepõem (contando a montagem antes de cada uma); os "slots" do
// estúdio são a capacidade do dia em blocos de 3 h.

export const REGRAS = { duracaoSlotMin: 180, antecedenciaH: 48, montagemPadraoMin: 60 };
export const PLATAFORMAS = ["TikTok Shop", "Shopee", "Mercado Livre", "Instagram", "YouTube", "Kwai", "Outra"] as const;
export const STATUS = ["Proposta", "Planejada", "Confirmada", "Realizada", "Cancelada", "Disponível"] as const;
export type Status = (typeof STATUS)[number];
/** Status em que a live ainda pode ser editada ou cancelada. */
export const ABERTOS: Status[] = ["Proposta", "Planejada", "Confirmada"];
export type Tipo = "LIVE" | "SLOT" | "COMPROMISSO";
export const NOME_TIPO: Record<Tipo, string> = { LIVE: "Live", SLOT: "Slot oferecido", COMPROMISSO: "Compromisso" };
export const EQUIPE = [["liveSeller", "Live seller"], ["especialista", "Especialista"], ["moderador", "Moderador"], ["tecnicoAV", "Técnico de AV"]] as const;
export type CampoEquipe = (typeof EQUIPE)[number][0];

export type ItemAgenda = {
  id: string; data: string; inicio: string; fim: string; estudioId: string; marcaId: string; descricao: string;
  plataformas: string[]; status: Status; tipo: Tipo; accountManager: string; observacoes: string;
  liveSeller: string; especialista: string; moderador: string; tecnicoAV: string; equipeOriginal: string;
  motivoCancelamento: string; origem: string; criadoPor: string; atualizadoPor: string; atualizadoEm: Date | null;
  /** Ligação com o TikTok fixada à mão (fase 3): "manual" usa roomIds (vazio = não houve live no TikTok). */
  vinculo: "auto" | "manual"; roomIds: string[];
};
export type Bloqueio = { id: string; estudioId: string; data: string; inicio: string; fim: string; motivo: string; criadoPor: string };
/** Horário segurado por uma solicitação em aberto (nova live ou alteração), até ela vencer (fase 4). */
export type Reserva = { id: string; estudioId: string; data: string; inicio: string; fim: string; liveId: string; marcaId: string; tipo: string };

const txt = (v: fs.Valor | undefined) => (typeof v === "string" ? v : v == null ? "" : String(v));
function deItem(d: fs.Documento & { _id: string }): ItemAgenda {
  const status = (STATUS as readonly string[]).includes(txt(d.status)) ? (d.status as Status) : "Planejada";
  const tipo = (["LIVE", "SLOT", "COMPROMISSO"].includes(txt(d.tipo)) ? d.tipo : "LIVE") as Tipo;
  return {
    id: d._id, data: txt(d.data), inicio: txt(d.inicio), fim: txt(d.fim), estudioId: txt(d.estudioId), marcaId: txt(d.marcaId),
    descricao: txt(d.descricao), plataformas: Array.isArray(d.plataformas) ? d.plataformas : [], status, tipo,
    accountManager: txt(d.accountManager), observacoes: txt(d.observacoes), liveSeller: txt(d.liveSeller), especialista: txt(d.especialista),
    moderador: txt(d.moderador), tecnicoAV: txt(d.tecnicoAV), equipeOriginal: txt(d.equipeOriginal), motivoCancelamento: txt(d.motivoCancelamento),
    origem: txt(d.origem), criadoPor: txt(d.criadoPor), atualizadoPor: txt(d.atualizadoPor), atualizadoEm: d.atualizadoEm instanceof Date ? d.atualizadoEm : null,
    vinculo: d.vinculo === "manual" ? "manual" : "auto", roomIds: Array.isArray(d.roomIds) ? d.roomIds : [],
  };
}
const deBloqueio = (d: fs.Documento & { _id: string }): Bloqueio => ({
  id: d._id, estudioId: txt(d.estudioId), data: txt(d.data), inicio: txt(d.inicio), fim: txt(d.fim), motivo: txt(d.motivo), criadoPor: txt(d.criadoPor),
});

// ---------- datas e horas ----------
export const minutos = (h: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h.trim());
  if (!m) return NaN;
  const hh = Number(m[1]), mm = Number(m[2]);
  return hh > 24 || mm > 59 || (hh === 24 && mm) ? NaN : hh * 60 + mm;
};
export const hora = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
export const somarDias = (dia: string, n: number) => new Date(Date.parse(dia + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
/** Instante (ms) de uma hora de São Paulo (sem horário de verão desde 2019). */
export const instante = (dia: string, h: string) => Date.parse(`${dia}T${hora(minutos(h))}:00-03:00`);
export const hojeSP = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
export const diaSemana = (dia: string) => (["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SAB"] as const)[new Date(dia + "T12:00:00Z").getUTCDay()];
/** Início (minutos) e fim (pode passar de 1440) de um registro. */
export function faixa(r: { inicio: string; fim: string }) {
  const i = minutos(r.inicio), f = minutos(r.fim);
  if (!Number.isFinite(i) || !Number.isFinite(f) || i === f || i >= 1440) return null;
  return { i, f: f < i ? f + 1440 : f };
}
/** Conta na ocupação do estúdio? (cancelados e slots oferecidos não ocupam). */
export const ocupa = (x: ItemAgenda) => x.status !== "Cancelada" && x.status !== "Disponível" && x.tipo !== "SLOT";

// ---------- leitura (cache curto, como os cadastros) ----------
const CACHE_MS = 60_000;
type Cache = Map<string, { expira: number; valor: Promise<unknown> }>;
const g = globalThis as typeof globalThis & { __vlCacheAgenda?: Cache };
const cache = (g.__vlCacheAgenda ??= new Map());
function lembrar<T>(chave: string, ler: () => Promise<T>): Promise<T> {
  const agora = Date.now();
  const hit = cache.get(chave);
  if (hit && hit.expira > agora) return hit.valor as Promise<T>;
  const valor = ler();
  cache.set(chave, { expira: agora + CACHE_MS, valor });
  valor.catch(() => cache.delete(chave));
  return valor;
}
export const esquecerAgenda = () => cache.clear();

/** Itens e bloqueios de `de` a `ate` (inclui um dia antes e um depois, para lives que passam da meia-noite). */
export function lerPeriodo(de: string, ate: string): Promise<{ itens: ItemAgenda[]; bloqueios: Bloqueio[]; reservas: Reserva[] }> {
  return lembrar(`${de}|${ate}`, async () => {
    const [a, b, s] = await Promise.all(["agenda", "bloqueios", "solicitacoes"].map((c) => fs.intervalo(c, "data", somarDias(de, -1), somarDias(ate, 1))));
    const ordem = (x: { data: string; inicio: string }, y: { data: string; inicio: string }) => x.data.localeCompare(y.data) || minutos(x.inicio) - minutos(y.inicio);
    const agora = Date.now();
    const reservas = s.filter((d) => ["Pendente", "Contraproposta"].includes(txt(d.status)) && ["NOVA_LIVE", "ALTERACAO"].includes(txt(d.tipo))
      && d.vencimento instanceof Date && d.vencimento.getTime() > agora)
      .map((d): Reserva => ({ id: d._id, estudioId: txt(d.estudioId), data: txt(d.data), inicio: txt(d.inicio), fim: txt(d.fim), liveId: txt(d.liveId), marcaId: txt(d.marcaId), tipo: txt(d.tipo) }));
    return { itens: a.map(deItem).sort(ordem), bloqueios: b.map(deBloqueio).sort(ordem), reservas: reservas.sort(ordem) };
  });
}
export async function obterItem(id: string) {
  const d = await fs.obter("agenda", id);
  return d ? { item: deItem(d), historico: lerHistorico(d.historico) as Historico[] } : null;
}
export async function obterBloqueio(id: string) {
  const d = await fs.obter("bloqueios", id);
  return d ? deBloqueio(d) : null;
}
export async function gravarItem(colecao: "agenda" | "bloqueios", id: string, dados: fs.Documento, por: string, mudancas: string[], novo: boolean) {
  const atual = novo ? null : await fs.obter(colecao, id);
  const campos: fs.Documento = { ...dados, atualizadoEm: new Date(), atualizadoPor: por, historico: linhaHistorico(atual?.historico, por, mudancas) };
  if (novo) await fs.criar(colecao, id, { ...campos, criadoEm: new Date(), criadoPor: por });
  else await fs.atualizar(colecao, id, campos);
  esquecerAgenda();
}
export async function apagarBloqueio(id: string) {
  await fs.excluir("bloqueios", id);
  esquecerAgenda();
}

// ---------- disponibilidade de um estúdio num dia ----------
export type Janela = { inicio: number; fim: number; inicioLive: number | null; maxLiveMin: number; slots: number };
export type Disponibilidade = {
  fechado: boolean; semHorario: boolean; excecao: string | null; feriado: string | null;
  abertura: number; fechamento: number; capacidade: number; slotsOcupados: number; saldo: number; slotsLivres: number;
  maiorLiveMin: number; janelas: Janela[]; conflitos: string[]; montagemMin: number;
};

export function expediente(e: Estudio, dia: string) {
  const x = e.excecoes.find((z) => z.data === dia);
  if (x) return x.fechado ? { fechado: true, excecao: x.motivo || "Fechado neste dia" } as const
    : { fechado: false, abertura: minutos(x.abertura), fechamento: minutos(x.fechamento) || 1440, slots: x.slots, excecao: x.motivo || "Horário especial" } as const;
  const h = e.horario.find((z) => z.dia === diaSemana(dia));
  if (!h) return null;
  return { fechado: false, abertura: minutos(h.abertura), fechamento: minutos(h.fechamento) || 1440, slots: h.slots, excecao: null } as const;
}

/** Ocupações do estúdio vistas a partir de `dia` (minutos relativos ao início do dia; inclui a montagem das lives). */
export function ocupacoes(e: Estudio, dia: string, itens: ItemAgenda[], bloqueios: Bloqueio[], ignorar?: string | string[], reservas: Reserva[] = []) {
  const base = Date.parse(dia + "T00:00:00Z");
  const fora = new Set(Array.isArray(ignorar) ? ignorar : ignorar ? [ignorar] : []);
  const out: { id: string; inicio: number; fim: number; tipo: "live" | "compromisso" | "bloqueio" | "reserva"; doDia: boolean; minutos: number }[] = [];
  const somar = (r: { id: string; estudioId: string; data: string; inicio: string; fim: string }, tipo: "live" | "compromisso" | "bloqueio" | "reserva") => {
    if (r.estudioId !== e.id || fora.has(r.id)) return;
    const desloc = Math.round((Date.parse(r.data + "T00:00:00Z") - base) / 86_400_000) * 1440;
    if (!Number.isFinite(desloc) || Math.abs(desloc) > 1440) return;
    const fx = faixa(r);
    if (!fx) return;
    out.push({ id: r.id, inicio: desloc + fx.i - (tipo === "live" || tipo === "reserva" ? e.montagemMin : 0), fim: desloc + fx.f, tipo, doDia: desloc === 0, minutos: fx.f - fx.i });
  };
  itens.filter(ocupa).forEach((x) => somar(x, x.tipo === "LIVE" ? "live" : "compromisso"));
  bloqueios.forEach((b) => somar(b, "bloqueio"));
  reservas.forEach((r) => somar(r, "reserva"));
  return out.sort((a, b) => a.inicio - b.inicio);
}

export function disponibilidade(e: Estudio, dia: string, itens: ItemAgenda[], bloqueios: Bloqueio[], feriados: Feriado[] = [], reservas: Reserva[] = []): Disponibilidade {
  const feriado = feriados.find((f) => f.ativo && f.data === dia)?.descricao ?? null;
  const ex = expediente(e, dia);
  const vazio = { slotsOcupados: 0, saldo: 0, slotsLivres: 0, maiorLiveMin: 0, janelas: [], conflitos: [], montagemMin: e.montagemMin, feriado };
  if (!ex) return { ...vazio, fechado: true, semHorario: true, excecao: null, abertura: 0, fechamento: 0, capacidade: 0 };
  if (ex.fechado) return { ...vazio, fechado: true, semHorario: false, excecao: ex.excecao, abertura: 0, fechamento: 0, capacidade: 0 };
  const { abertura, fechamento } = ex;
  const ocup = ocupacoes(e, dia, itens, bloqueios, undefined, reservas);
  const conflitos: string[] = [];
  let slotsOcupados = 0;
  for (const o of ocup) {
    if (o.tipo === "live" && o.doDia) {
      slotsOcupados += Math.ceil(o.minutos / REGRAS.duracaoSlotMin);
      if (o.inicio < abertura || o.fim > fechamento) conflitos.push(o.id);
    }
  }
  for (let i = 0; i < ocup.length; i++) for (let j = i + 1; j < ocup.length && ocup[j].inicio < ocup[i].fim; j++) if (ocup[i].tipo !== "reserva" && ocup[j].tipo !== "reserva") conflitos.push(ocup[i].id, ocup[j].id);
  // Janelas livres dentro do expediente.
  const unidos: { inicio: number; fim: number }[] = [];
  for (const o of ocup.map((x) => ({ inicio: Math.max(abertura, x.inicio), fim: Math.min(fechamento, x.fim) })).filter((x) => x.fim > x.inicio)) {
    const u = unidos[unidos.length - 1];
    if (u && o.inicio <= u.fim) u.fim = Math.max(u.fim, o.fim);
    else unidos.push({ ...o });
  }
  const janelas: Janela[] = [];
  let cursor = abertura;
  const janela = (a: number, b: number) => {
    if (b <= a) return;
    const maxLive = Math.max(0, b - a - e.montagemMin);
    janelas.push({ inicio: a, fim: b, inicioLive: maxLive > 0 ? a + e.montagemMin : null, maxLiveMin: maxLive, slots: Math.floor((b - a) / (REGRAS.duracaoSlotMin + e.montagemMin)) });
  };
  for (const u of unidos) { if (u.inicio > cursor) janela(cursor, u.inicio); cursor = Math.max(cursor, u.fim); }
  janela(cursor, fechamento);
  const saldo = Math.max(0, ex.slots - slotsOcupados);
  return {
    fechado: false, semHorario: false, excecao: ex.excecao, feriado, abertura, fechamento, capacidade: ex.slots, slotsOcupados, saldo,
    slotsLivres: Math.min(saldo, janelas.reduce((s, j) => s + j.slots, 0)), maiorLiveMin: Math.max(0, ...janelas.map((j) => j.maxLiveMin)),
    janelas, conflitos: [...new Set(conflitos)], montagemMin: e.montagemMin,
  };
}

// ---------- validação de uma live nova ou editada ----------
export type Proposta = { data: string; inicio: string; fim: string; estudio: Estudio; original: ItemAgenda | null };
/**
 * Confere horário, expediente e conflitos (com a montagem). Devolve o erro ou se a mudança é fora da regra
 * de antecedência (exige a permissão "_excecao" e justificativa).
 */
export function validarHorario(p: Proposta, itens: ItemAgenda[], bloqueios: Bloqueio[], agora = Date.now(), reservas: Reserva[] = [], ignorarReserva?: string): { erro: string } | { excepcional: boolean; slots: number; minutos: number } {
  const { estudio: e, original } = p;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data) || new Date(p.data + "T12:00:00Z").toISOString().slice(0, 10) !== p.data) return { erro: "Data inválida." };
  const fx = faixa(p);
  if (!fx) return { erro: "Horário inválido: use HH:MM, com início e fim diferentes." };
  const duracao = fx.f - fx.i;
  if (duracao > 12 * 60) return { erro: "A live passa de 12 horas. Confira o horário." };
  const inicio = instante(p.data, p.inicio);
  if (inicio - e.montagemMin * 60_000 < agora) return { erro: "A montagem desta live já começou ou o horário já passou." };
  const anterior = original ? instante(original.data, original.inicio) : inicio;
  if (original && anterior - e.montagemMin * 60_000 < agora) return { erro: "A montagem da live original já começou: não dá mais para mudar." };
  const excepcional = Math.min(inicio, anterior) - agora < REGRAS.antecedenciaH * 3_600_000;
  if (e.categoria !== "EXTERNO") {
    const ex = expediente(e, p.data);
    if (!ex || ex.fechado) return { erro: `${e.nome} está fechado em ${p.data.split("-").reverse().join("/")}.` };
    if (fx.i - e.montagemMin < ex.abertura || fx.f > ex.fechamento) return { erro: `A live e a montagem (${e.montagemMin} min antes) precisam caber entre ${hora(ex.abertura)} e ${ex.fechamento === 1440 ? "24:00" : hora(ex.fechamento)}.` };
  }
  const ignorar = [original?.id ?? "", ignorarReserva ?? ""].filter(Boolean);
  const choque = ocupacoes(e, p.data, itens, bloqueios, ignorar, reservas).find((o) => fx.i - e.montagemMin < o.fim && fx.f > o.inicio);
  if (choque) return { erro: `Conflito com ${choque.tipo === "bloqueio" ? "um bloqueio" : choque.tipo === "live" ? "outra live (ou a montagem dela)" : choque.tipo === "reserva" ? "um horário pré-reservado por uma solicitação em análise" : "um compromisso"} das ${hora(choque.inicio)} às ${hora(choque.fim)}.` };
  return { excepcional, slots: e.categoria === "EXTERNO" ? 0 : Math.ceil(duracao / REGRAS.duracaoSlotMin), minutos: duracao };
}
