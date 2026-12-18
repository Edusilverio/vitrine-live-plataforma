import "server-only";
import { GoogleAuth } from "google-auth-library";
import { DEMO } from "@/lib/demo/modo";
import * as demo from "@/lib/demo/armazem";

// Cliente mínimo da API REST do Firestore (modo nativo). Usa a mesma credencial do BigQuery:
// conta de serviço do Cloud Run em produção, ADC do gcloud no computador.
// Só tipos simples: texto, número inteiro, booleano, nulo, data e lista de textos.

const PROJETO = process.env.FIRESTORE_PROJETO || process.env.BQ_PROJETO || "seu-projeto";
const BANCO = process.env.FIRESTORE_BANCO || "(default)";
const RAIZ = `projects/${PROJETO}/databases/${BANCO}/documents`;
const URL_BASE = `https://firestore.googleapis.com/v1/${RAIZ}`;

const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/datastore"] });

export type Valor = string | number | boolean | null | Date | string[];
export type Documento = Record<string, Valor>;

type ValorFs =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: ValorFs[] } };

function paraFs(v: Valor): ValorFs {
  if (v === null) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map((s) => ({ stringValue: s })) } };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  return { stringValue: v };
}

function deFs(v: ValorFs): Valor {
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("timestampValue" in v) return new Date(v.timestampValue);
  if ("arrayValue" in v) return (v.arrayValue.values ?? []).map((x) => String(deFs(x)));
  return null;
}

function campos(d: Documento) {
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, paraFs(v)]));
}

type DocFs = { name: string; fields?: Record<string, ValorFs> };
function lerDoc(d: DocFs): Documento & { _id: string } {
  const out: Documento & { _id: string } = { _id: decodeURIComponent(d.name.split("/").pop()!) };
  for (const [k, v] of Object.entries(d.fields ?? {})) out[k] = deFs(v);
  return out;
}

export class ErroFirestore extends Error {
  status: number;
  constructor(status: number, msg: string) {
    super(msg);
    this.status = status;
  }
}

// Na demo, as operações vão para o arquivo local; os erros saem como ErroFirestore, igual ao banco de verdade.
function naDemo<T>(p: Promise<T>): Promise<T> {
  return p.catch((e) => { throw e instanceof demo.ErroDemo ? new ErroFirestore(e.status, e.message) : e; });
}

async function chamar(caminho: string, init: RequestInit = {}): Promise<Response> {
  const cliente = await auth.getClient();
  const { token } = await cliente.getAccessToken();
  const r = await fetch(URL_BASE + caminho, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
    // O signal desliga a memoização de GET do Next: sem ele, uma leitura feita depois de uma gravação
    // na mesma requisição devolvia o dado antigo (bug do loop de troca de senha, 10/12/2026).
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok && r.status !== 404) {
    const txt = await r.text().catch(() => "");
    throw new ErroFirestore(r.status, `Firestore ${r.status}: ${txt.slice(0, 300)}`);
  }
  return r;
}

const ref = (colecao: string, id: string) => `/${colecao}/${encodeURIComponent(id)}`;

export async function obter(colecao: string, id: string) {
  if (DEMO) return naDemo(demo.obter(colecao, id));
  const r = await chamar(ref(colecao, id));
  if (r.status === 404) return null;
  return lerDoc(await r.json());
}

export async function listar(colecao: string) {
  if (DEMO) return naDemo(demo.listar(colecao));
  const docs: (Documento & { _id: string })[] = [];
  let pagina = "";
  do {
    const r = await chamar(`/${colecao}?pageSize=300${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ""}`);
    if (r.status === 404) break;
    const j = (await r.json()) as { documents?: DocFs[]; nextPageToken?: string };
    docs.push(...(j.documents ?? []).map(lerDoc));
    pagina = j.nextPageToken ?? "";
  } while (pagina);
  return docs;
}

/** Cria o documento; falha com status 409 se o id já existir. */
export async function criar(colecao: string, id: string, dados: Documento) {
  if (DEMO) return naDemo(demo.criar(colecao, id, dados));
  await chamar(`/${colecao}?documentId=${encodeURIComponent(id)}`, {
    method: "POST",
    body: JSON.stringify({ fields: campos(dados) }),
  });
}

/** Atualiza só os campos informados; falha (404) se o documento não existir. */
export async function atualizar(colecao: string, id: string, dados: Documento) {
  if (DEMO) return naDemo(demo.atualizar(colecao, id, dados));
  const mascara = Object.keys(dados).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
  const r = await chamar(`${ref(colecao, id)}?${mascara}&currentDocument.exists=true`, {
    method: "PATCH",
    body: JSON.stringify({ fields: campos(dados) }),
  });
  if (r.status === 404) throw new ErroFirestore(404, "Documento não encontrado.");
}

export async function excluir(colecao: string, id: string) {
  if (DEMO) return naDemo(demo.excluir(colecao, id));
  await chamar(ref(colecao, id), { method: "DELETE" });
}

/** Documentos de uma coleção com `campo` entre `de` e `ate` (inclusive), por texto. Um só campo: não precisa de índice composto. */
export async function intervalo(colecao: string, campo: string, de: string, ate: string) {
  if (DEMO) return naDemo(demo.intervalo(colecao, campo, de, ate));
  const filtro = (op: string, v: string) => ({ fieldFilter: { field: { fieldPath: campo }, op, value: { stringValue: v } } });
  const r = await chamar(":runQuery", {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: colecao }],
        where: { compositeFilter: { op: "AND", filters: [filtro("GREATER_THAN_OR_EQUAL", de), filtro("LESS_THAN_OR_EQUAL", ate)] } },
      },
    }),
  });
  if (r.status === 404) return [];
  const j = (await r.json()) as { document?: DocFs }[];
  return j.flatMap((x) => (x.document ? [lerDoc(x.document)] : []));
}
