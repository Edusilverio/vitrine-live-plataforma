import "server-only";
import Link from "next/link";
import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";

/** Quem vê a área de estúdios e equipe e o que pode editar. */
export async function acessoOperacao() {
  const u = await usuarioAtual();
  if (!u) redirect("/login");
  if (u.trocarSenha) redirect("/conta?primeiro=1");
  const p = (k: string) => pode(u.acessos, k);
  const pode_ = { estudios: p("estudios:configurar"), horarios: p("horarios:configurar"), marcas: p("marca:cadastrar") };
  if (!p("estudios:ver") && !pode_.estudios && !pode_.horarios && !pode_.marcas) redirect("/sem-acesso");
  return { u, pode: pode_ };
}

export function AbasOperacao({ ativa }: { ativa: "estudios" | "equipe" | "marcas" | "feriados" }) {
  const abas = [["estudios", "/estudios", "Estúdios"], ["equipe", "/estudios/equipe", "Equipe"], ["marcas", "/estudios/marcas", "Marcas"], ["feriados", "/estudios/feriados", "Feriados"]] as const;
  return (
    <nav aria-label="Seções da operação" className="mb-5 flex gap-1 overflow-x-auto border-b border-borda">
      {abas.map(([id, href, rotulo]) => (
        <Link key={id} href={href} aria-current={id === ativa ? "page" : undefined}
          className={"-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition " + (id === ativa ? "border-online text-online" : "border-transparent text-tinta-2 hover:text-tinta")}>
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}

export const linkPrimario = "rounded-lg bg-livestream px-4 py-2.5 font-semibold text-marca transition hover:bg-livestream-600";
export const pilula = (ativo: boolean) =>
  ativo ? <span className="rounded-full bg-bom/10 px-2.5 py-1 text-xs font-medium text-bom">Ativo</span>
    : <span className="rounded-full bg-fundo px-2.5 py-1 text-xs font-medium text-tinta-3">Inativo</span>;
