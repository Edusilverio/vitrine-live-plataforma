import "server-only";
import * as fs from "@/lib/gcp/firestore";
import { linhaHistorico, lerHistorico, type Historico } from "@/lib/auth/perfis";

// Cadastros da operação (fase 1, 15/12/2026), vindos do sistema anterior da operação com os mesmos ids:
//   estudios/{id}       estúdio, horário semanal e exceções por data
//   profissionais/{id}  equipe fixa e freelancers
//   marcas/{id}         marcas da agenda, ligadas a um grupo do Cadastro de contas
//   feriados/{AAAA-MM-DD}
// Listas guardadas como texto (o cliente do Firestore só grava listas de texto):
//   horario:  "SEG|08:00|24:00|3"  (dia|abertura|fechamento|slots; dia ausente = fechado)
//   excecoes: JSON {data, fechado, abertura, fechamento, slots, motivo}

export type Categoria = "PROPRIO" | "SHOPPING" | "EXTERNO";
export const NOME_CATEGORIA: Record<Categoria, string> = { PROPRIO: "Próprio", SHOPPING: "Shopping", EXTERNO: "Externo" };
export const DIAS = ["SEG", "TER", "QUA", "QUI", "SEX", "SAB", "DOM"] as const;
export type Dia = (typeof DIAS)[number];
export const NOME_DIA: Record<Dia, string> = { SEG: "Segunda", TER: "Terça", QUA: "Quarta", QUI: "Quinta", SEX: "Sexta", SAB: "Sábado", DOM: "Domingo" };

export type HorarioDia = { dia: Dia; abertura: string; fechamento: string; slots: number };
export type Excecao = { data: string; fechado: boolean; abertura: string; fechamento: string; slots: number; motivo: string };
export type Estudio = {
  id: string; nome: string; nomeCompleto: string; categoria: Categoria; ordem: number; ativo: boolean;
  localizacao: string; montagemMin: number; horario: HorarioDia[]; excecoes: Excecao[];
};

export const FUNCOES = ["RESPONSAVEL_OPERACOES", "ACCOUNT_MANAGER", "LIVE_SELLER", "ESPECIALISTA", "MODERADOR", "TECNICO_AV"] as const;
export type Funcao = (typeof FUNCOES)[number];
export const NOME_FUNCAO: Record<Funcao, string> = {
  RESPONSAVEL_OPERACOES: "Responsável de operações", ACCOUNT_MANAGER: "Account manager", LIVE_SELLER: "Live seller",
  ESPECIALISTA: "Especialista", MODERADOR: "Moderador", TECNICO_AV: "Técnico de AV",
};
export type Vinculo = "colaborador" | "freelancer";
export type Profissional = {
  id: string; nome: string; email: string; vinculo: Vinculo; funcoes: Funcao[];
  /** Ids dos estúdios; ["TODOS"] = todos, inclusive os criados depois. */
  estudios: string[]; usuario: string; ativo: boolean;
};

export type Marca = {
  id: string; nome: string; grupo: string; accountManager: string; frequenciaSemanal: number | null; duracaoMin: number | null; ativo: boolean; observacoes: string;
};
export type Feriado = { data: string; descricao: string; ativo: boolean };

const HORA = /^([01]\d|2[0-4]):[0-5]\d$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
export const horaValida = (h: string) => HORA.test(h) && (h < "24:00" || h === "24:00");
export const dataValida = (d: string) => DATA.test(d);

export function lerHorario(v: fs.Valor | undefined): HorarioDia[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((s) => {
    const [dia, abertura, fechamento, slots] = s.split("|");
    return (DIAS as readonly string[]).includes(dia) && horaValida(abertura) && horaValida(fechamento)
      ? [{ dia: dia as Dia, abertura, fechamento, slots: Math.max(1, Number(slots) || 1) }] : [];
  }).sort((a, b) => DIAS.indexOf(a.dia) - DIAS.indexOf(b.dia));
}
export const gravarHorario = (h: HorarioDia[]) => h.map((x) => `${x.dia}|${x.abertura}|${x.fechamento}|${x.slots}`);

export function lerExcecoes(v: fs.Valor | undefined): Excecao[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((s) => {
    try {
      const j = JSON.parse(s) as Excecao;
      return dataValida(j.data) ? [{ data: j.data, fechado: !!j.fechado, abertura: j.abertura ?? "", fechamento: j.fechamento ?? "", slots: Number(j.slots) || 0, motivo: String(j.motivo ?? "") }] : [];
    } catch { return []; }
  }).sort((a, b) => a.data.localeCompare(b.data));
}
export const gravarExcecoes = (e: Excecao[]) => e.map((x) => JSON.stringify(x));

// ---------- cache curto (como usuários e perfis) ----------
const CACHE_MS = 60_000;
type Cache = Map<string, { expira: number; valor: Promise<unknown> }>;
const g = globalThis as typeof globalThis & { __vlCacheOperacao?: Cache };
const cache = (g.__vlCacheOperacao ??= new Map());
function lembrar<T>(chave: string, ler: () => Promise<T>): Promise<T> {
  const agora = Date.now();
  const hit = cache.get(chave);
  if (hit && hit.expira > agora) return hit.valor as Promise<T>;
  const valor = ler();
  cache.set(chave, { expira: agora + CACHE_MS, valor });
  valor.catch(() => cache.delete(chave));
  return valor;
}
export const esquecerOperacao = (colecao: string) => cache.delete(colecao);

export function listarEstudios(): Promise<Estudio[]> {
  return lembrar("estudios", async () =>
    (await fs.listar("estudios"))
      .map((d): Estudio => ({
        id: d._id,
        nome: String(d.nome ?? d._id),
        nomeCompleto: String(d.nomeCompleto ?? d.nome ?? d._id),
        categoria: (["PROPRIO", "SHOPPING", "EXTERNO"].includes(String(d.categoria)) ? d.categoria : "EXTERNO") as Categoria,
        ordem: typeof d.ordem === "number" ? d.ordem : 999,
        ativo: d.ativo !== false,
        localizacao: String(d.localizacao ?? ""),
        montagemMin: typeof d.montagemMin === "number" ? d.montagemMin : 60,
        horario: lerHorario(d.horario),
        excecoes: lerExcecoes(d.excecoes),
      }))
      .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR")),
  );
}

export function listarProfissionais(): Promise<Profissional[]> {
  return lembrar("profissionais", async () =>
    (await fs.listar("profissionais"))
      .map((d): Profissional => ({
        id: d._id,
        nome: String(d.nome ?? d._id),
        email: String(d.email ?? ""),
        vinculo: d.vinculo === "freelancer" ? "freelancer" : "colaborador",
        funcoes: (Array.isArray(d.funcoes) ? d.funcoes : []).filter((f): f is Funcao => (FUNCOES as readonly string[]).includes(f)),
        estudios: Array.isArray(d.estudios) ? d.estudios : [],
        usuario: String(d.usuario ?? ""),
        ativo: d.ativo !== false,
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
  );
}

export function listarMarcas(): Promise<Marca[]> {
  return lembrar("marcas", async () =>
    (await fs.listar("marcas"))
      .map((d): Marca => ({
        id: d._id,
        nome: String(d.nome ?? d._id),
        grupo: String(d.grupo ?? ""),
        accountManager: String(d.accountManager ?? ""),
        frequenciaSemanal: typeof d.frequenciaSemanal === "number" ? d.frequenciaSemanal : null,
        duracaoMin: typeof d.duracaoMin === "number" ? d.duracaoMin : null,
        ativo: d.ativo !== false,
        observacoes: String(d.observacoes ?? ""),
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
  );
}

export function listarFeriados(): Promise<Feriado[]> {
  return lembrar("feriados", async () =>
    (await fs.listar("feriados"))
      .filter((d) => dataValida(d._id))
      .map((d): Feriado => ({ data: d._id, descricao: String(d.descricao ?? ""), ativo: d.ativo !== false }))
      .sort((a, b) => a.data.localeCompare(b.data)),
  );
}

/** Histórico de um cadastro (as últimas alterações ficam no próprio documento). */
export async function historicoDe(colecao: string, id: string): Promise<Historico[]> {
  return lerHistorico((await fs.obter(colecao, id))?.historico);
}

/** Grava (cria ou atualiza) com histórico e autoria. */
export async function gravar(colecao: string, id: string, dados: fs.Documento, por: string, mudancas: string[]) {
  const atual = await fs.obter(colecao, id);
  const campos: fs.Documento = { ...dados, atualizadoEm: new Date(), atualizadoPor: por, historico: linhaHistorico(atual?.historico, por, atual ? mudancas : ["Cadastro criado", ...mudancas]) };
  if (atual) await fs.atualizar(colecao, id, campos);
  else await fs.criar(colecao, id, { ...campos, criadoEm: new Date(), criadoPor: por });
  esquecerOperacao(colecao);
}

export async function apagar(colecao: string, id: string) {
  await fs.excluir(colecao, id);
  esquecerOperacao(colecao);
}
