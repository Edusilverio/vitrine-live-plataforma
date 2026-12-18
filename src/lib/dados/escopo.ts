import "server-only";
import type { Usuario } from "@/lib/auth/usuarios";
import { agrupar, listarContas, type Grupo } from "./contas";
import type { Escopo } from "./macro";

export type OpcaoFiltro = { valor: string; rotulo: string; secao?: "Shoppings" | "Marcas" };
export type FiltroGrupo = { valor: string; opcoes: OpcaoFiltro[] };

/** Contas que o usuário pode ver pelo cadastro. null = todas (equipe interna sem restrição). */
function contasDoUsuario(u: Usuario, grupos: Grupo[]): Set<string> | null {
  // Cliente sem nada marcado não vê nada (nunca "tudo" por engano).
  if (u.grupos === null && u.creators === null) return u.restrito ? new Set() : null;
  const s = new Set(u.creators ?? []);
  for (const g of grupos) if (u.grupos?.includes(g.chave)) g.contas.forEach((c) => s.add(c));
  return s;
}

/**
 * Escopo de uma página: cadastro do usuário (RLS, aplicado no servidor) ∩ filtro de segmento/grupo da URL (?seg=).
 * Valores do filtro: "" (todos), "shopping", "marca", "shopping:Shopping Horizonte", "marca:Aurora Cosméticos".
 */
export async function escopoPagina(u: Usuario, sp: Record<string, string | string[] | undefined>): Promise<{ escopo: Escopo; filtro: FiltroGrupo }> {
  const grupos = agrupar(await listarContas());
  const permitidas = contasDoUsuario(u, grupos);
  const visiveis = permitidas === null ? grupos : grupos.filter((g) => g.contas.some((c) => permitidas.has(c)));

  const opcoes: OpcaoFiltro[] = [{ valor: "", rotulo: permitidas === null ? "Todos" : "Tudo o que tenho acesso" }];
  const shoppings = visiveis.filter((g) => g.segmento === "shopping");
  const marcas = visiveis.filter((g) => g.segmento === "marca");
  if (shoppings.length > 1) opcoes.push({ valor: "shopping", rotulo: "Todos os shoppings" });
  if (marcas.length > 1) opcoes.push({ valor: "marca", rotulo: "Todas as marcas" });
  for (const g of shoppings) opcoes.push({ valor: g.chave, rotulo: g.nome, secao: "Shoppings" });
  for (const g of marcas) opcoes.push({ valor: g.chave, rotulo: g.nome, secao: "Marcas" });

  const pedido = typeof sp.seg === "string" ? sp.seg : "";
  const valor = opcoes.some((o) => o.valor === pedido) ? pedido : "";
  let filtradas: Set<string> | null = null;
  if (valor === "shopping" || valor === "marca") filtradas = new Set(visiveis.filter((g) => g.segmento === valor).flatMap((g) => g.contas));
  else if (valor) filtradas = new Set(visiveis.find((g) => g.chave === valor)?.contas ?? []);

  let creators: string[] | null;
  if (permitidas === null) creators = filtradas ? [...filtradas] : null;
  else creators = filtradas ? [...filtradas].filter((c) => permitidas.has(c)) : [...permitidas];

  return {
    escopo: creators === null ? { todos: true, creators: [], valores: u.verValores } : { todos: false, creators, valores: u.verValores },
    filtro: { valor, opcoes },
  };
}
