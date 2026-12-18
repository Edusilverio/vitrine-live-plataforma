import "server-only";
import { consultar, tabela } from "@/lib/bq/cliente";
import { agrupar, listarContas } from "@/lib/dados/contas";
import { faixa, lerPeriodo, minutos, ocupa, somarDias, type ItemAgenda } from "@/lib/dados/agenda";
import { listarMarcas, type Marca } from "@/lib/dados/estudios";

// Fase 3: live da agenda (operada pela agência) × live no TikTok (macro_lives).
// Caminho: marca da agenda → grupo do Cadastro de contas → contas do TikTok → live dessas contas no horário.
// Automático por sobreposição de horário; quem opera pode fixar à mão (agenda.vinculo = "manual", agenda.roomIds).
// O horário sozinho não serve: há várias lives de lojas ao mesmo tempo.

export type LiveTikTok = {
  room_id: string; creator: string; nome: string; data: string; inicio: string; duracao_s: number;
  gmv: number; itens: number; espectadores: number;
};
export type Estado = "ligada" | "sem_live" | "sem_conta" | "aguardando" | "confirmada_sem_live";
export const NOME_ESTADO: Record<Estado, string> = {
  ligada: "Ligada ao TikTok", sem_live: "Sem live no TikTok", sem_conta: "Marca sem conta ligada",
  aguardando: "Aguardando dados", confirmada_sem_live: "Sem live (confirmado)",
};
export type Conciliada = { item: ItemAgenda; marca: Marca | null; contas: string[]; estado: Estado; lives: LiveTikTok[]; manual: boolean };

const MACRO = tabela("macro_lives");
const FOLGA_MIN = 45; // a live real pode começar um pouco antes ou passar do fim planejado

export function livesTikTok(de: string, ate: string, contas?: string[]): Promise<LiveTikTok[]> {
  return consultar<LiveTikTok>(
    `SELECT room_id, creator_usuario AS creator, creator_nome AS nome, CAST(data AS STRING) AS data,
            FORMAT_DATETIME('%H:%M', DATETIME(inicio_ts, 'America/Sao_Paulo')) AS inicio, IFNULL(duracao_s, 0) AS duracao_s,
            IFNULL(CAST(gmv_atribuido AS FLOAT64), 0) AS gmv, IFNULL(itens_atribuidos, 0) AS itens, IFNULL(espectadores, 0) AS espectadores
     FROM ${MACRO} WHERE data BETWEEN DATE(@de) AND DATE(@ate) ${contas ? "AND creator_usuario IN UNNEST(@contas)" : ""}
     ORDER BY inicio_ts`,
    contas ? { de, ate, contas } : { de, ate },
  );
}
const ultimaData = () => consultar<{ d: string | null }>(`SELECT CAST(MAX(data) AS STRING) AS d FROM ${MACRO}`).then((r) => r[0]?.d ?? null);

/** Minutos de sobreposição entre a live da agenda (com folga) e a do TikTok, vista a partir do dia da agenda. */
export function sobreposicao(x: ItemAgenda, l: LiveTikTok) {
  const fx = faixa(x);
  if (!fx) return 0;
  const desloc = Math.round((Date.parse(l.data + "T00:00:00Z") - Date.parse(x.data + "T00:00:00Z")) / 86_400_000) * 1440;
  const ini = desloc + minutos(l.inicio), fim = ini + l.duracao_s / 60;
  return Math.max(0, Math.min(fx.f + FOLGA_MIN, fim) - Math.max(fx.i - FOLGA_MIN, ini));
}

/** Contas do TikTok de cada marca da agenda (pelo grupo ligado no cadastro da marca). */
export async function contasPorMarca(): Promise<{ marcas: Marca[]; contas: Map<string, string[]> }> {
  const [marcas, contas] = await Promise.all([listarMarcas(), listarContas()]);
  const grupos = new Map(agrupar(contas).map((g) => [g.chave, g.contas]));
  return { marcas, contas: new Map(marcas.map((m) => [m.id, grupos.get(m.grupo) ?? []])) };
}

/** Agenda do período ligada às lives do TikTok, e as lives das marcas que ficaram fora da agenda. */
export async function conciliar(de: string, ate: string) {
  const [{ itens }, { marcas, contas }, ultima] = await Promise.all([lerPeriodo(de, ate), contasPorMarca(), ultimaData()]);
  const todasContas = [...new Set([...contas.values()].flat())];
  const tiktok = await livesTikTok(somarDias(de, -1), somarDias(ate, 1), todasContas.length ? todasContas : ["-"]);
  const porRoom = new Map(tiktok.map((l) => [l.room_id, l]));
  const agenda = itens.filter((x) => x.tipo === "LIVE" && ocupa(x) && x.data >= de && x.data <= ate);

  // Primeiro as ligações manuais; depois, as automáticas pela maior sobreposição (cada live do TikTok vai para uma só).
  const usadas = new Set<string>();
  const resultado = new Map<string, Conciliada>();
  for (const x of agenda) {
    if (x.vinculo !== "manual") continue;
    const lives = x.roomIds.map((r) => porRoom.get(r)).filter((l): l is LiveTikTok => !!l);
    x.roomIds.forEach((r) => usadas.add(r));
    resultado.set(x.id, { item: x, marca: marcas.find((m) => m.id === x.marcaId) ?? null, contas: contas.get(x.marcaId) ?? [], manual: true,
      estado: x.roomIds.length ? "ligada" : "confirmada_sem_live", lives });
  }
  const pares: { x: ItemAgenda; l: LiveTikTok; ov: number }[] = [];
  for (const x of agenda) {
    if (resultado.has(x.id)) continue;
    const cs = new Set(contas.get(x.marcaId) ?? []);
    for (const l of tiktok) if (cs.has(l.creator) && !usadas.has(l.room_id)) { const ov = sobreposicao(x, l); if (ov > 0) pares.push({ x, l, ov }); }
  }
  pares.sort((a, b) => b.ov - a.ov);
  const auto = new Map<string, LiveTikTok[]>();
  for (const p of pares) {
    if (usadas.has(p.l.room_id)) continue;
    usadas.add(p.l.room_id);
    auto.set(p.x.id, [...(auto.get(p.x.id) ?? []), p.l]);
  }
  for (const x of agenda) {
    if (resultado.has(x.id)) continue;
    const cs = contas.get(x.marcaId) ?? [];
    const lives = (auto.get(x.id) ?? []).sort((a, b) => a.data.localeCompare(b.data) || a.inicio.localeCompare(b.inicio));
    const estado: Estado = lives.length ? "ligada" : !cs.length ? "sem_conta" : !ultima || x.data > ultima ? "aguardando" : "sem_live";
    resultado.set(x.id, { item: x, marca: marcas.find((m) => m.id === x.marcaId) ?? null, contas: cs, estado, lives, manual: false });
  }
  const linhas = agenda.map((x) => resultado.get(x.id)!);
  const foraDaAgenda = tiktok.filter((l) => l.data >= de && l.data <= ate && !usadas.has(l.room_id));
  return { linhas, foraDaAgenda, ultima, marcas, contas };
}

/**
 * Para marcas sem conta ligada: contas do TikTok com live no mesmo horário em boa parte das lives da agenda.
 * Só uma pista para ligar a marca no cadastro (o horário sozinho não prova nada).
 */
export async function pistasDeConta(linhas: Conciliada[], de: string, ate: string) {
  const semConta = linhas.filter((c) => c.estado === "sem_conta");
  if (!semConta.length) return new Map<string, { conta: string; nome: string; vezes: number; de: number }[]>();
  const todas = await livesTikTok(somarDias(de, -1), somarDias(ate, 1));
  const porMarca = new Map<string, ItemAgenda[]>();
  for (const c of semConta) porMarca.set(c.item.marcaId, [...(porMarca.get(c.item.marcaId) ?? []), c.item]);
  const out = new Map<string, { conta: string; nome: string; vezes: number; de: number }[]>();
  for (const [marcaId, xs] of porMarca) {
    const n = new Map<string, { nome: string; vezes: number }>();
    for (const x of xs) for (const c of new Set(todas.filter((l) => sobreposicao(x, l) >= 30).map((l) => l.creator)))
      n.set(c, { nome: todas.find((l) => l.creator === c)!.nome, vezes: (n.get(c)?.vezes ?? 0) + 1 });
    out.set(marcaId, [...n].map(([conta, v]) => ({ conta, ...v, de: xs.length })).filter((v) => v.vezes >= 2 && v.vezes / xs.length >= 0.6).sort((a, b) => b.vezes - a.vezes).slice(0, 2));
  }
  return out;
}
