// Período dos dashboards: lido da URL (?p=30d ou ?de=AAAA-MM-DD&ate=AAAA-MM-DD).
// Datas no fuso de São Paulo, como a coluna `data` das tabelas.

export type Preset = "7d" | "30d" | "90d" | "mes" | "mes_ant" | "ano" | "tudo";

export const PRESETS: { id: Preset; rotulo: string }[] = [
  { id: "7d", rotulo: "7 dias" },
  { id: "30d", rotulo: "30 dias" },
  { id: "90d", rotulo: "90 dias" },
  { id: "mes", rotulo: "Este mês" },
  { id: "mes_ant", rotulo: "Mês passado" },
  { id: "ano", rotulo: "Ano" },
  { id: "tudo", rotulo: "Tudo" },
];

export type Periodo = {
  de: string;
  ate: string;
  preset: Preset | null;
  /** Período imediatamente anterior, com o mesmo número de dias (para variação). */
  anteriorDe: string;
  anteriorAte: string;
  dias: number;
  rotulo: string;
};

const INICIO_DADOS = "2026-03-25"; // primeira live na macro_lives

export function hojeSP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

function soma(d: string, dias: number): string {
  const x = new Date(d + "T12:00:00Z");
  x.setUTCDate(x.getUTCDate() + dias);
  return x.toISOString().slice(0, 10);
}

function diff(de: string, ate: string): number {
  return Math.round((Date.parse(ate + "T12:00:00Z") - Date.parse(de + "T12:00:00Z")) / 86_400_000) + 1;
}

const dataValida = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

export function lerPeriodo(sp: Record<string, string | string[] | undefined>): Periodo {
  const hoje = hojeSP();
  const ontem = soma(hoje, -1); // a live de hoje ainda não está na base (export das 07:00 traz até ontem)
  let de: string, ate: string;
  let preset: Preset | null = null;

  if (dataValida(sp.de) && dataValida(sp.ate) && sp.de <= sp.ate) {
    de = sp.de;
    ate = sp.ate;
  } else {
    preset = (PRESETS.find((p) => p.id === sp.p)?.id ?? "30d") as Preset;
    ate = ontem;
    switch (preset) {
      case "7d": de = soma(ontem, -6); break;
      case "90d": de = soma(ontem, -89); break;
      case "mes": de = hoje.slice(0, 8) + "01"; break;
      case "mes_ant": {
        const ini = soma(hoje.slice(0, 8) + "01", -1).slice(0, 8) + "01";
        de = ini;
        ate = soma(hoje.slice(0, 8) + "01", -1);
        break;
      }
      case "ano": de = hoje.slice(0, 4) + "-01-01"; break;
      case "tudo": de = INICIO_DADOS; break;
      default: de = soma(ontem, -29);
    }
    if (de > ate) de = ate;
  }
  const dias = diff(de, ate);
  const anteriorAte = soma(de, -1);
  const anteriorDe = soma(anteriorAte, -(dias - 1));
  return { de, ate, preset, anteriorDe, anteriorAte, dias, rotulo: `${fmtData(de)} – ${fmtData(ate)}` };
}

export function fmtData(d: string, ano = true): string {
  const [a, m, dia] = d.slice(0, 10).split("-");
  return ano ? `${dia}/${m}/${a}` : `${dia}/${m}`;
}

/** Query string que preserva o período atual (para links entre páginas). */
export function qsPeriodo(p: Periodo): string {
  return p.preset ? `p=${p.preset}` : `de=${p.de}&ate=${p.ate}`;
}
