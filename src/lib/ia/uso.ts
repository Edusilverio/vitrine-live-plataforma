import "server-only";
import { randomUUID } from "node:crypto";
import * as fs from "@/lib/gcp/firestore";
import { hojeSP } from "@/lib/periodo";
import { notificar } from "@/lib/dados/notificacoes";
import { emailAdminAmbiente } from "@/lib/auth/usuarios";

// Limites e consumo dos relatórios com IA.
// config/ia = limites (mudam sem novo deploy); ia_uso/<AAAA-MM> = consumo do mês (todos);
// ia_uso/<AAAA-MM-DD>|<e-mail> = relatórios da pessoa no dia. Custo = ESTIMATIVA por tokens (preço por 1 milhão,
// em dólar, configurável). A conta real é a do faturamento do GCP (alerta de orçamento lá).

export type Limites = {
  relatoriosDia: number;       // por pessoa
  orcamentoMesUSD: number;     // todos juntos
  consultasBasico: number;     // consultas ao BigQuery por relatório
  consultasAvancado: number;
  mbPorConsulta: number;       // teto de leitura por consulta
  precoEntradaUSD: number;     // por 1 milhão de tokens
  precoSaidaUSD: number;
};
export const LIMITES_PADRAO: Limites = {
  relatoriosDia: 40, orcamentoMesUSD: 30, consultasBasico: 6, consultasAvancado: 15, mbPorConsulta: 2000, precoEntradaUSD: 0.5, precoSaidaUSD: 3,
};

export async function lerLimites(): Promise<Limites> {
  const d = await fs.obter("config", "ia").catch(() => null);
  const l = { ...LIMITES_PADRAO };
  for (const k of Object.keys(l) as (keyof Limites)[]) if (typeof d?.[k] === "number" && (d[k] as number) > 0) l[k] = d[k] as number;
  return l;
}

const mes = () => hojeSP().slice(0, 7);
const idDia = (email: string) => `${hojeSP()}|${email.toLowerCase()}`;

export type Consumo = { mesUSD: number; relatoriosMes: number; hoje: number };
export async function consumo(email: string): Promise<Consumo> {
  const [m, d] = await Promise.all([fs.obter("ia_uso", mes()).catch(() => null), fs.obter("ia_uso", idDia(email)).catch(() => null)]);
  return { mesUSD: Number(m?.custoUSD ?? 0), relatoriosMes: Number(m?.relatorios ?? 0), hoje: Number(d?.relatorios ?? 0) };
}

export const custoUSD = (l: Limites, entrada: number, saida: number) => (entrada * l.precoEntradaUSD + saida * l.precoSaidaUSD) / 1e6;

/** Antes de começar: null = pode; texto = motivo do bloqueio (e a pessoa e o root são avisados no sininho). */
export async function podeComecar(email: string, l: Limites): Promise<string | null> {
  const c = await consumo(email);
  let motivo: string | null = null;
  if (c.mesUSD >= l.orcamentoMesUSD) motivo = `O orçamento do mês para relatórios com IA acabou (US$ ${c.mesUSD.toFixed(2)} de US$ ${l.orcamentoMesUSD.toFixed(2)}). Volta no dia 1º, ou suba o limite.`;
  else if (c.hoje >= l.relatoriosDia) motivo = `Você chegou ao limite de ${l.relatoriosDia} relatórios por dia. Volta amanhã.`;
  if (motivo) await avisar(email, "Limite de relatórios com IA", motivo, `limite|${hojeSP()}|${email}`);
  return motivo;
}

/** Soma o consumo de um relatório e avisa ao passar de 80% e de 100% do orçamento do mês. */
export async function registrar(email: string, l: Limites, entrada: number, saida: number, bytes: number) {
  const custo = custoUSD(l, entrada, saida);
  const [m, d] = await Promise.all([fs.obter("ia_uso", mes()), fs.obter("ia_uso", idDia(email))]);
  const antes = Number(m?.custoUSD ?? 0);
  const depois = antes + custo;
  const novoMes: fs.Documento = {
    custoUSD: depois, relatorios: Number(m?.relatorios ?? 0) + 1,
    tokensEntrada: Number(m?.tokensEntrada ?? 0) + entrada, tokensSaida: Number(m?.tokensSaida ?? 0) + saida,
    bytesLidos: Number(m?.bytesLidos ?? 0) + bytes, atualizadoEm: new Date(),
  };
  const novoDia: fs.Documento = { email: email.toLowerCase(), dia: hojeSP(), relatorios: Number(d?.relatorios ?? 0) + 1, custoUSD: Number(d?.custoUSD ?? 0) + custo, atualizadoEm: new Date() };
  await Promise.all([
    m ? fs.atualizar("ia_uso", mes(), novoMes) : fs.criar("ia_uso", mes(), novoMes),
    d ? fs.atualizar("ia_uso", idDia(email), novoDia) : fs.criar("ia_uso", idDia(email), novoDia),
  ]);
  for (const pct of [0.8, 1]) {
    const teto = l.orcamentoMesUSD * pct;
    if (antes < teto && depois >= teto)
      await avisar(email, "Orçamento dos relatórios com IA",
        pct < 1 ? `Já foram usados ${Math.round((depois / l.orcamentoMesUSD) * 100)}% do orçamento do mês (US$ ${depois.toFixed(2)} de US$ ${l.orcamentoMesUSD.toFixed(2)}).`
          : `O orçamento do mês acabou (US$ ${depois.toFixed(2)} de US$ ${l.orcamentoMesUSD.toFixed(2)}). Novos relatórios ficam bloqueados até o dia 1º.`, `orc|${mes()}|${pct}`);
  }
  return custo;
}

// Um aviso por chave (não repete o mesmo aviso a cada tentativa).
async function avisar(email: string, titulo: string, texto: string, chave: string) {
  const id = chave.replace(/[\/]/g, "_");
  if (await fs.obter("ia_avisos", id).catch(() => null)) return;
  await fs.criar("ia_avisos", id, { criadoEm: new Date(), texto }).catch(() => {});
  await notificar([email, emailAdminAmbiente() ?? ""], { titulo, texto, link: "/" });
}

// ---------- relatórios salvos ----------
export type RelatorioSalvo = {
  id: string; dono: string; titulo: string; preset: string; periodo: string; modelo: string;
  conteudo: string; pedidos: string[]; consultas: string[]; custoUSD: number; criadoEm: string; atualizadoEm: string;
  /** Pontos que a conferência automática ainda encontrou no texto final (para o usuário conferir). */
  avisos?: string[];
  /** Como foi a revisão automática (ex.: "Revisado 1 vez. Rascunho: 9 ponto(s); final: 5."). */
  revisao?: string;
};
const txt = (v: fs.Valor | undefined) => (typeof v === "string" ? v : "");
const deDoc = (d: fs.Documento & { _id: string }): RelatorioSalvo => ({
  id: d._id, dono: txt(d.dono), titulo: txt(d.titulo), preset: txt(d.preset), periodo: txt(d.periodo), modelo: txt(d.modelo),
  conteudo: txt(d.conteudo), pedidos: Array.isArray(d.pedidos) ? d.pedidos : [], consultas: Array.isArray(d.consultas) ? d.consultas : [],
  custoUSD: Number(d.custoUSD ?? 0), avisos: Array.isArray(d.avisos) ? d.avisos.map(String) : [], revisao: txt(d.revisao),
  criadoEm: d.criadoEm instanceof Date ? d.criadoEm.toISOString() : "", atualizadoEm: d.atualizadoEm instanceof Date ? d.atualizadoEm.toISOString() : "",
});

export async function obterRelatorio(id: string, dono: string) {
  const d = await fs.obter("relatorios_ia", id);
  if (!d || txt(d.dono) !== dono.toLowerCase()) return null;
  return { r: deDoc(d), conversa: txt(d.conversa) };
}
export async function meusRelatorios(dono: string): Promise<Omit<RelatorioSalvo, "conteudo" | "consultas">[]> {
  const docs = await fs.intervalo("relatorios_ia", "dono", dono.toLowerCase(), dono.toLowerCase());
  return docs.map(deDoc).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm)).slice(0, 50)
    .map(({ conteudo: _c, consultas: _q, ...r }) => r);
}
export async function salvarRelatorio(id: string | null, dados: Omit<RelatorioSalvo, "id" | "criadoEm" | "atualizadoEm">, conversa: string) {
  const campos: fs.Documento = {
    ...dados, dono: dados.dono.toLowerCase(), conteudo: dados.conteudo.slice(0, 200_000),
    pedidos: dados.pedidos.slice(-30), consultas: dados.consultas.slice(-60).map((c) => c.slice(0, 8000)),
    conversa: conversa.length > 700_000 ? "" : conversa, atualizadoEm: new Date(),
  };
  if (id) { await fs.atualizar("relatorios_ia", id, campos); return id; }
  const novo = randomUUID();
  await fs.criar("relatorios_ia", novo, { ...campos, criadoEm: new Date() });
  return novo;
}
export async function excluirRelatorio(id: string, dono: string) {
  if (await obterRelatorio(id, dono)) await fs.excluir("relatorios_ia", id);
}
