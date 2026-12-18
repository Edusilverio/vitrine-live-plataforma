import "server-only";
// Firestore da demo: as mesmas operações do cliente REST (lib/gcp/firestore.ts), num arquivo JSON local.
// Datas ficam como { "$data": "ISO" } no arquivo e voltam como Date.
import fs from "node:fs";
import path from "node:path";
import { PASTA_DEMO } from "./modo";
import type { Documento } from "@/lib/gcp/firestore";

const ARQUIVO = path.join(PASTA_DEMO, "firestore.json");
type Banco = Record<string, Record<string, Documento>>;
const g = globalThis as typeof globalThis & { __demoBanco?: { banco: Banco; lidoEm: number } };

const reviver = (_: string, v: unknown) => (v && typeof v === "object" && "$data" in v ? new Date((v as { $data: string }).$data) : v);

function banco(): Banco {
  const mtime = fs.existsSync(ARQUIVO) ? fs.statSync(ARQUIVO).mtimeMs : 0;
  if (!g.__demoBanco || g.__demoBanco.lidoEm < mtime) {
    const b = mtime ? (JSON.parse(fs.readFileSync(ARQUIVO, "utf8"), reviver) as Banco) : {};
    g.__demoBanco = { banco: b, lidoEm: mtime || Date.now() };
  }
  return g.__demoBanco.banco;
}
function gravar() {
  const b = banco();
  const saida = JSON.stringify(b, (_, v) => (v instanceof Date ? { $data: v.toISOString() } : v));
  fs.mkdirSync(PASTA_DEMO, { recursive: true });
  fs.writeFileSync(ARQUIVO, saida);
  g.__demoBanco = { banco: b, lidoEm: fs.statSync(ARQUIVO).mtimeMs };
}
const copia = (id: string, d: Documento) => ({ ...d, _id: id }) as Documento & { _id: string };
const colecao = (c: string) => (banco()[c] ??= {});

export class ErroDemo extends Error {
  status: number;
  constructor(status: number, msg: string) { super(msg); this.status = status; }
}

export async function obter(c: string, id: string) {
  const d = colecao(c)[id];
  return d ? copia(id, d) : null;
}
export async function listar(c: string) {
  return Object.entries(colecao(c)).map(([id, d]) => copia(id, d));
}
export async function criar(c: string, id: string, dados: Documento) {
  if (colecao(c)[id]) throw new ErroDemo(409, "Documento já existe.");
  colecao(c)[id] = { ...dados };
  gravar();
}
export async function atualizar(c: string, id: string, dados: Documento) {
  const atual = colecao(c)[id];
  if (!atual) throw new ErroDemo(404, "Documento não encontrado.");
  colecao(c)[id] = { ...atual, ...dados };
  gravar();
}
export async function excluir(c: string, id: string) {
  delete colecao(c)[id];
  gravar();
}
export async function intervalo(c: string, campo: string, de: string, ate: string) {
  return Object.entries(colecao(c))
    .filter(([, d]) => typeof d[campo] === "string" && (d[campo] as string) >= de && (d[campo] as string) <= ate)
    .map(([id, d]) => copia(id, d));
}
