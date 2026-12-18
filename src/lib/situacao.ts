/** Situação de uma conta da carteira no período: filtro ?contas= do relatório por shopping. */
export type Situacao = "todas" | "ativas" | "paradas";

export const SITUACOES: { id: Situacao; rotulo: string }[] = [
  { id: "todas", rotulo: "Toda a carteira" },
  { id: "ativas", rotulo: "Com live no período" },
  { id: "paradas", rotulo: "Sem live no período" },
];

export function lerSituacao(v: string | string[] | undefined): Situacao {
  return v === "ativas" || v === "paradas" ? v : "todas";
}
