import type { Grupo } from "@/lib/dados/contas";

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const IGNORAR = new Set(["brasil", "br", "oficial", "store", "loja", "shop", "the", "de", "da", "do"]);
const palavras = (s: string) => norm(s).split(" ").filter((w) => w.length > 2 && !IGNORAR.has(w));

/** Grupo do Cadastro de contas com o nome mais parecido com o da marca ("Grupo Aurora — Aurora Cosméticos" → "Aurora Cosméticos"). */
export function sugerirGrupo(nome: string, grupos: Grupo[]): string {
  const p = palavras(nome);
  let melhor = { chave: "", nota: 0 };
  for (const g of grupos) {
    const q = palavras(g.nome);
    const comum = p.filter((w) => q.some((x) => x === w || (w.length > 4 && (x.startsWith(w) || w.startsWith(x))))).length;
    const nota = comum / Math.max(1, Math.min(p.length, q.length)) + (g.segmento === "marca" ? 0.01 : 0);
    if (comum && nota > melhor.nota) melhor = { chave: g.chave, nota };
  }
  return melhor.nota >= 0.5 ? melhor.chave : "";
}
