import "server-only";
import * as fs from "@/lib/gcp/firestore";
import { PERFIS_PADRAO, TODAS, POR_ESTUDIO, type Perfil } from "./papeis";

// Perfis ficam na coleção "perfis" (id = id do perfil). Os padrões valem até a primeira edição.
const COLECAO = "perfis";
const CACHE_MS = 60_000;
const g = globalThis as typeof globalThis & { __vlCachePerfis?: { expira: number; valor: Promise<Perfil[]> } };

const validas = new Set([...TODAS, ...POR_ESTUDIO.map((p) => `*|${p}`)]);
/** Só chaves conhecidas (gerais, "*|ação" e "estudio|ação" de ações por estúdio). */
export function limparChaves(chaves: string[]): string[] {
  return [...new Set(chaves.filter((k) => validas.has(k) || (k.includes("|") && POR_ESTUDIO.includes(k.split("|")[1]))))].sort();
}

function deDoc(d: fs.Documento & { _id: string }): Perfil {
  const padrao = PERFIS_PADRAO.find((p) => p.id === d._id);
  return {
    id: d._id,
    nome: String(d.nome ?? padrao?.nome ?? d._id),
    descricao: String(d.descricao ?? padrao?.descricao ?? ""),
    restrito: typeof d.restrito === "boolean" ? d.restrito : padrao?.restrito ?? false,
    chaves: Array.isArray(d.chaves) ? limparChaves(d.chaves) : padrao?.chaves ?? [],
    padrao: !!padrao,
  };
}

export function listarPerfis(): Promise<Perfil[]> {
  const agora = Date.now();
  if (g.__vlCachePerfis && g.__vlCachePerfis.expira > agora) return g.__vlCachePerfis.valor;
  const valor = fs.listar(COLECAO).then((docs) => {
    const salvos = docs.map(deDoc);
    const ids = new Set(salvos.map((p) => p.id));
    const todos = [...PERFIS_PADRAO.filter((p) => !ids.has(p.id)), ...salvos];
    const ordem = PERFIS_PADRAO.map((p) => p.id);
    const pos = (p: Perfil) => (ordem.includes(p.id) ? ordem.indexOf(p.id) : 99);
    return todos.sort((a, b) => pos(a) - pos(b) || a.nome.localeCompare(b.nome, "pt-BR"));
  });
  g.__vlCachePerfis = { expira: agora + CACHE_MS, valor };
  valor.catch(() => { g.__vlCachePerfis = undefined; });
  return valor;
}

export function esquecerPerfis() {
  g.__vlCachePerfis = undefined;
}

export async function obterPerfil(id: string): Promise<Perfil | null> {
  return (await listarPerfis()).find((p) => p.id === id) ?? null;
}

export type DadosPerfil = { nome: string; descricao: string; restrito: boolean; chaves: string[] };

/** Grava o perfil (cria o documento se for a primeira edição de um padrão). Guarda o histórico no próprio documento. */
export async function salvarPerfil(id: string, dados: DadosPerfil, por: string, mudancas: string[], novo = false) {
  const atual = await fs.obter(COLECAO, id);
  const historico = linhaHistorico(atual?.historico, por, novo ? ["Perfil criado", ...mudancas] : mudancas);
  const campos: fs.Documento = {
    nome: dados.nome, descricao: dados.descricao, restrito: dados.restrito, chaves: limparChaves(dados.chaves),
    atualizadoEm: new Date(), atualizadoPor: por, historico,
  };
  if (atual) await fs.atualizar(COLECAO, id, campos);
  else await fs.criar(COLECAO, id, { ...campos, criadoEm: new Date(), criadoPor: por });
  esquecerPerfis();
}

export async function excluirPerfil(id: string) {
  await fs.excluir(COLECAO, id);
  esquecerPerfis();
}

export async function historicoPerfil(id: string): Promise<Historico[]> {
  return lerHistorico((await fs.obter(COLECAO, id))?.historico);
}

// ---------- Histórico (as últimas alterações ficam no próprio documento; o BigQuery guarda a cópia) ----------

export type Historico = { em: string; por: string; mudancas: string[] };
const MAX_HISTORICO = 60;

export function linhaHistorico(anterior: fs.Valor | undefined, por: string, mudancas: string[]): string[] {
  const lista = Array.isArray(anterior) ? anterior : [];
  if (!mudancas.length) return lista;
  return [JSON.stringify({ em: new Date().toISOString(), por, mudancas }), ...lista].slice(0, MAX_HISTORICO);
}

export function lerHistorico(v: fs.Valor | undefined): Historico[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((s) => {
    try {
      const j = JSON.parse(s) as Historico;
      return j && typeof j.em === "string" && Array.isArray(j.mudancas) ? [j] : [];
    } catch {
      return [];
    }
  });
}
