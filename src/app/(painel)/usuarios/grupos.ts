import "server-only";
import { agrupar, listarContas } from "@/lib/dados/contas";
import type { OpcaoGrupo } from "./formularios";

/** Shoppings e marcas para marcar no cadastro do usuário (vêm do Cadastro de contas). */
export async function opcoesGrupos(): Promise<OpcaoGrupo[]> {
  return agrupar(await listarContas()).map((g) => ({ chave: g.chave, nome: g.nome, segmento: g.segmento, contas: g.contas.length }));
}
