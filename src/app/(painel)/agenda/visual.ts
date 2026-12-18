// Cores da agenda por status (as mesmas da agenda que a operação já usa), claro e escuro.
// O status também vai escrito no cartão: a cor nunca é a única pista.
export const COR_STATUS: Record<string, string> = {
  Confirmada: "bg-[#2b2f77] text-white border-l-[3px] border-[#ff7a59]",
  Planejada: "bg-[#d3d5ed] text-[#41445d] border-l-[3px] border-[#9397c2] dark:bg-[#42465f] dark:text-[#e9eafd]",
  Proposta: "bg-[#ffe9c0] text-[#6b4a00] border-l-[3px] border-[#e9a100] dark:bg-[#4a3a17] dark:text-[#ffe2a6]",
  Realizada: "bg-[#e8e9f7] text-[#2b2f77] border-l-[3px] border-[#8f93d6] dark:bg-[#2e3260] dark:text-[#d5d7f5]",
  Cancelada: "bg-[#fcebec] text-[#a52229] border-l-[3px] border-[#e8a3a6] dark:bg-[#4a2c30] dark:text-[#ffaaa9]",
  Disponível: "bg-[#e8f5ef] text-[#326d60] border border-dashed border-[#80aa9e] dark:bg-[#233e37] dark:text-[#a9e0d1]",
};
export const COR_BLOQUEIO = "bg-[repeating-linear-gradient(135deg,#dce2e0_0_6px,#e9eeec_6px_12px)] text-[#465853] dark:bg-[repeating-linear-gradient(135deg,#3c4946_0_6px,#2f3b38_6px_12px)] dark:text-[#d5e1de]";
export const COR_LIVRE = "border border-dashed border-[#80aa9e] bg-[#e8f5ef] text-[#326d60] dark:border-[#568c7e] dark:bg-[#233e37] dark:text-[#a9e0d1]";
export const COR_MONTAGEM = "bg-[#a8bdb7] dark:bg-[#536c65]";

export const LEGENDA = ["Proposta", "Planejada", "Confirmada", "Realizada", "Cancelada"] as const;
export const br = (d: string) => d.split("-").reverse().join("/");
const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const diaCurto = (d: string) => DIAS_CURTOS[new Date(d + "T12:00:00Z").getUTCDay()];
export const diaLongo = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

// Situação da ligação agenda × TikTok (fase 3).
export const COR_ESTADO: Record<string, string> = {
  ligada: "bg-bom/10 text-bom",
  sem_live: "bg-amarelo-store text-[#6b4a00] dark:bg-[#3a2c0a] dark:text-amarelo-friend",
  sem_conta: "bg-fundo text-tinta-2",
  aguardando: "bg-realce text-online",
  confirmada_sem_live: "bg-fundo text-tinta-2",
};

// Situação das solicitações (fase 4). O nome vai escrito junto: a cor nunca é a única pista.
export const COR_SOL: Record<string, string> = {
  Pendente: "bg-amarelo-store text-[#6b4a00] dark:bg-[#3a2c0a] dark:text-amarelo-friend",
  Contraproposta: "bg-realce text-online",
  "Em negociação": "bg-realce text-online",
  Aprovada: "bg-bom/10 text-bom",
  Recusada: "bg-[#fcebec] text-[#a52229] dark:bg-[#4a2c30] dark:text-[#ffaaa9]",
  Retirada: "bg-fundo text-tinta-2",
  Expirada: "bg-fundo text-tinta-2",
};
export const COR_RESERVA = "border border-dashed border-[#e9a100] bg-[#fff6e3] text-[#6b4a00] dark:border-[#a77a1c] dark:bg-[#3a2c0a] dark:text-[#ffe2a6]";

// Situação do pós-live (fase 5). O nome vai escrito junto: a cor nunca é a única pista.
export const COR_POS: Record<string, string> = {
  "Aguardando feedback": "bg-amarelo-store text-[#6b4a00] dark:bg-[#3a2c0a] dark:text-amarelo-friend",
  Rascunho: "bg-realce text-online",
  Concluído: "bg-bom/10 text-bom",
  "Falta registrar a realização": "bg-fundo text-tinta-2",
  "Não se aplica": "bg-fundo text-tinta-3",
};
