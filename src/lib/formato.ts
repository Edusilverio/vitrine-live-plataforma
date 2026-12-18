const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const brl2 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const dec1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export type Formato = "brl" | "brl2" | "int" | "pct" | "pct2" | "horas" | "dec1" | "seg" | "compacto";

const vazio = (v: number | null | undefined): v is null | undefined => v === null || v === undefined || !isFinite(v);

export function fmt(v: number | null | undefined, f: Formato): string {
  if (vazio(v)) return "–";
  switch (f) {
    case "brl": return brl.format(v);
    case "brl2": return brl2.format(v);
    case "int": return int.format(v);
    case "pct": return dec1.format(v * 100) + "%";
    case "pct2": return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v * 100) + "%";
    case "horas": return v >= 100 ? int.format(v) + " h" : dec1.format(v) + " h";
    case "dec1": return dec1.format(v);
    case "seg": return v >= 60 ? `${Math.floor(v / 60)}min ${Math.round(v % 60)}s` : `${Math.round(v)}s`;
    case "compacto": return compacto(v);
  }
}

export function compacto(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return dec1.format(v / 1e6) + " mi";
  if (a >= 1e4) return int.format(v / 1e3) + " mil";
  return int.format(v);
}

export function brlCompacto(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return "R$ " + dec1.format(v / 1e6) + " mi";
  if (a >= 1e4) return "R$ " + int.format(v / 1e3) + " mil";
  return brl.format(v);
}

/** Divisão que devolve null em vez de Infinity/NaN (NaN = valor oculto para o usuário). */
export const div = (a: number | null | undefined, b: number | null | undefined): number | null => {
  if (a == null || b == null || b === 0) return null;
  const r = a / b;
  return Number.isFinite(r) ? r : null;
};

export function variacao(atual: number | null, anterior: number | null): number | null {
  if (atual == null || anterior == null || anterior === 0) return null;
  const r = atual / anterior - 1;
  return Number.isFinite(r) ? r : null;
}
