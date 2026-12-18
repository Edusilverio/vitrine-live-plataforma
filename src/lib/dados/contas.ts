import "server-only";
import { consultar, tabela } from "@/lib/bq/cliente";
import * as fs from "@/lib/gcp/firestore";

// Dimensão de contas (base de dimensões do sistema): cada conta do TikTok pertence a um segmento
// (shopping ou marca) e a um grupo (o shopping ou a marca). Fica no Firestore, coleção "contas"
// (id = @ da conta). Sem cadastro, vale a sugestão automática pelo nome; quem tem "contas:editar" corrige na tela.

export type Segmento = "shopping" | "marca";
export const NOME_SEGMENTO: Record<Segmento, string> = { shopping: "Shopping", marca: "Marca" };

export type Conta = {
  conta: string;
  nome: string;
  lives: number;
  ultima: string | null;
  /** Data da primeira live (AAAA-MM-DD). */
  primeira: string | null;
  segmento: Segmento | null;
  grupo: string | null;
  /** true = vem da sugestão pelo nome (ainda não conferida). */
  sugerido: boolean;
  atualizadoPor: string | null;
};

/** Chave de um grupo, usada no filtro e no cadastro do usuário: "shopping:Shopping Horizonte". */
export const chaveGrupo = (s: Segmento, g: string) => `${s}:${g}`;
export function lerChave(chave: string): { segmento: Segmento; grupo: string } | null {
  const i = chave.indexOf(":");
  const s = chave.slice(0, i), g = chave.slice(i + 1);
  return (s === "shopping" || s === "marca") && g ? { segmento: s, grupo: g } : null;
}

// Regras de sugestão (nome + @). Nomes ambíguos ficam para conferir.
const REGRAS: [RegExp, string][] = [
  [/horizonte|\bshz\b|shz$/, "Shopping Horizonte"],
  [/atl[aâ]ntico/, "Shopping Atlântico"],
];
const A_CONFERIR = [/outlet/, /galeria/];

export function sugerir(conta: string, nome: string): { segmento: Segmento | null; grupo: string | null } {
  const nomeMin = nome.toLowerCase();
  const texto = `${nomeMin} ${conta.toLowerCase()}`;
  // Sigla no fim do @ (ex.: verticeshz) ou como palavra no nome.
  for (const [re, grupo] of REGRAS) if (re.test(nomeMin) || re.test(conta.toLowerCase())) return { segmento: "shopping", grupo };
  if (A_CONFERIR.some((re) => re.test(texto))) return { segmento: null, grupo: null };
  return { segmento: "marca", grupo: nome.trim() || conta };
}

const COLECAO = "contas";
const CACHE_MS = 60_000;
const g = globalThis as typeof globalThis & { __vlContas?: { expira: number; valor: Promise<(fs.Documento & { _id: string })[]> } };

function cadastros() {
  if (!g.__vlContas || g.__vlContas.expira < Date.now()) {
    const valor = fs.listar(COLECAO);
    g.__vlContas = { expira: Date.now() + CACHE_MS, valor };
    valor.catch(() => { g.__vlContas = undefined; });
  }
  return g.__vlContas.valor;
}

/** Todas as contas com lives na macro, com o segmento/grupo cadastrado ou sugerido. */
export async function listarContas(): Promise<Conta[]> {
  const [bq, docs] = await Promise.all([
    consultar<{ conta: string; nome: string; lives: number; ultima: string | null; primeira: string | null }>(
      `SELECT creator_usuario AS conta, ARRAY_AGG(creator_nome ORDER BY data DESC LIMIT 1)[OFFSET(0)] AS nome,
              COUNT(*) AS lives, CAST(MAX(data) AS STRING) AS ultima, CAST(MIN(data) AS STRING) AS primeira
       FROM ${tabela("macro_lives")} GROUP BY 1 ORDER BY lives DESC`,
    ),
    cadastros(),
  ]);
  const porId = new Map(docs.map((d) => [d._id, d]));
  return bq.map((c) => {
    const d = porId.get(c.conta);
    const seg = d?.segmento === "shopping" || d?.segmento === "marca" ? (d.segmento as Segmento) : null;
    if (d) {
      return { ...c, segmento: seg, grupo: seg && typeof d.grupo === "string" && d.grupo ? d.grupo : null, sugerido: false,
        atualizadoPor: typeof d.atualizadoPor === "string" ? d.atualizadoPor : null };
    }
    return { ...c, ...sugerir(c.conta, c.nome ?? ""), sugerido: true, atualizadoPor: null };
  });
}

export type Grupo = { chave: string; segmento: Segmento; nome: string; contas: string[] };

/** Grupos (shoppings e marcas) com as contas de cada um, em ordem alfabética. */
export function agrupar(contas: Conta[]): Grupo[] {
  const m = new Map<string, Grupo>();
  for (const c of contas) {
    if (!c.segmento || !c.grupo) continue;
    const chave = chaveGrupo(c.segmento, c.grupo);
    const gr = m.get(chave) ?? { chave, segmento: c.segmento, nome: c.grupo, contas: [] };
    gr.contas.push(c.conta);
    m.set(chave, gr);
  }
  return [...m.values()].sort((a, b) => a.segmento.localeCompare(b.segmento) * -1 || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Grava o segmento/grupo de uma conta (segmento null = "a conferir"). */
export async function salvarConta(conta: string, segmento: Segmento | null, grupo: string | null, por: string) {
  const dados = { segmento: segmento ?? "", grupo: segmento ? (grupo ?? "") : "", atualizadoEm: new Date(), atualizadoPor: por };
  try {
    await fs.atualizar(COLECAO, conta, dados);
  } catch (e) {
    if (e instanceof fs.ErroFirestore && e.status === 404) await fs.criar(COLECAO, conta, dados);
    else throw e;
  }
  g.__vlContas = undefined;
}
