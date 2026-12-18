import "server-only";
import { randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import * as fs from "@/lib/gcp/firestore";

export type FormatoDrive = "sheets" | "slides";

// Arquivo (planilha ou apresentação) à espera da autorização do Google (fica entre o clique em "Google Sheets" e a volta do Google).
// Firestore, para funcionar com mais de uma instância do Cloud Run; apagada ao concluir. Válida por 15 min.
const COLECAO = "exportacoes";
const VALIDADE_MS = 15 * 60_000;
const LIMITE_FIRESTORE = 900_000; // documento do Firestore vai até 1 MiB

export async function guardarExportacao(dono: string, nome: string, arquivo: Buffer, formato: FormatoDrive = "sheets"): Promise<string | null> {
  const dados = gzipSync(arquivo).toString("base64");
  if (dados.length > LIMITE_FIRESTORE) return null;
  const id = randomBytes(18).toString("base64url");
  await fs.criar(COLECAO, id, { dono, nome: nome.slice(0, 150), formato, dados, criadoEm: new Date() });
  return id;
}

export async function lerExportacao(id: string, dono: string): Promise<{ nome: string; formato: FormatoDrive; arquivo: Buffer } | null> {
  if (!/^[\w-]{20,40}$/.test(id)) return null;
  const d = await fs.obter(COLECAO, id);
  if (!d || d.dono !== dono) return null;
  const criado = d.criadoEm instanceof Date ? d.criadoEm.getTime() : 0;
  if (Date.now() - criado > VALIDADE_MS) { await fs.excluir(COLECAO, id).catch(() => {}); return null; }
  return { nome: String(d.nome ?? "Vitrine Live"), formato: d.formato === "slides" ? "slides" : "sheets", arquivo: gunzipSync(Buffer.from(String(d.dados ?? ""), "base64")) };
}

export const apagarExportacao = (id: string) => fs.excluir(COLECAO, id).catch(() => {});
