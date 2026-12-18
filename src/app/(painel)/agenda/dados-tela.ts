import "server-only";
import { listarEstudios, listarMarcas, listarProfissionais, type Estudio } from "@/lib/dados/estudios";
import type { OpcoesLive } from "./editor";

/** Opções do formulário de live: os estúdios em que a pessoa pode agir, marcas ativas e a equipe. */
export async function opcoesLive(podeEm: (e: Estudio) => boolean, manter?: { estudioId: string; marcaId: string }): Promise<OpcoesLive> {
  const [estudios, marcas, pessoas] = await Promise.all([listarEstudios(), listarMarcas(), listarProfissionais()]);
  return {
    estudios: estudios.filter((e) => podeEm(e) || e.id === manter?.estudioId).map((e) => ({ id: e.id, nome: e.nome, montagemMin: e.montagemMin })),
    marcas: marcas.filter((m) => m.ativo || m.id === manter?.marcaId).map((m) => ({ id: m.id, nome: m.nome, accountManager: m.accountManager })),
    pessoas: pessoas.filter((p) => p.ativo).map((p) => ({ nome: p.nome, funcoes: p.funcoes, estudios: p.estudios })),
  };
}
