import Link from "next/link";
import { Aviso, CabecalhoPagina, Cartao } from "@/components/ui";
import { FUNCOES, listarEstudios, listarProfissionais, NOME_FUNCAO } from "@/lib/dados/estudios";
import { AbasOperacao, acessoOperacao, linkPrimario, pilula } from "../comum";

export const metadata = { title: "Equipe · Vitrine Live" };

export default async function PaginaEquipe({ searchParams }: { searchParams: Promise<{ salvo?: string; funcao?: string; vinculo?: string }> }) {
  const { pode } = await acessoOperacao();
  const sp = await searchParams;
  const [equipe, estudios] = await Promise.all([listarProfissionais(), listarEstudios()]);
  const nomeEst = (id: string) => estudios.find((e) => e.id === id)?.nome ?? "estúdio removido";
  const vis = equipe.filter((p) => (!sp.funcao || p.funcoes.includes(sp.funcao as never)) && (!sp.vinculo || p.vinculo === sp.vinculo));
  const filtro = (k: string, v: string, t: string) => {
    const q = new URLSearchParams({ ...(sp.funcao ? { funcao: sp.funcao } : {}), ...(sp.vinculo ? { vinculo: sp.vinculo } : {}) });
    if ((sp as Record<string, string | undefined>)[k] === v) q.delete(k); else q.set(k, v);
    const on = (sp as Record<string, string | undefined>)[k] === v;
    return <Link key={k + v} href={`/estudios/equipe${q.size ? "?" + q : ""}`} aria-pressed={on} className={"rounded-full border px-3 py-1 text-xs font-medium transition " + (on ? "border-online bg-realce text-online" : "border-borda text-tinta-2 hover:text-tinta")}>{t}</Link>;
  };
  return (
    <>
      <CabecalhoPagina exportar={false} titulo="Estúdios e equipe" subtitulo="Equipe fixa e freelancers que operam as lives."
        direita={pode.estudios && <Link href="/estudios/equipe/novo" className={linkPrimario}>+ Nova pessoa</Link>} />
      <AbasOperacao ativa="equipe" />
      {sp.salvo && <div className="mb-4"><Aviso>Cadastro salvo.</Aviso></div>}
      <Cartao>
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          {filtro("vinculo", "colaborador", "Fixos")}{filtro("vinculo", "freelancer", "Freelancers")}
          <span className="mx-1 h-4 w-px bg-borda" aria-hidden />
          {FUNCOES.map((f) => filtro("funcao", f, NOME_FUNCAO[f]))}
          <span className="num ml-auto text-sm text-tinta-3">{vis.length} de {equipe.length}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-borda text-[11px] tracking-wider text-tinta-3 uppercase">
              <tr><th className="py-2.5 pr-4 font-medium">Nome</th><th className="py-2.5 pr-4 font-medium">Funções</th><th className="hidden py-2.5 pr-4 font-medium md:table-cell">Estúdios</th><th className="py-2.5 pr-4 font-medium">Vínculo</th><th className="py-2.5 pr-4 font-medium">Situação</th><th className="py-2.5"><span className="sr-only">Ações</span></th></tr>
            </thead>
            <tbody className="divide-y divide-borda">
              {vis.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 pr-4"><span className="font-medium text-tinta">{p.nome}</span>{p.usuario && <div className="text-xs text-tinta-3">usuário do hub: {p.usuario}</div>}</td>
                  <td className="py-3 pr-4 text-tinta-2">{p.funcoes.map((f) => NOME_FUNCAO[f]).join(", ")}</td>
                  <td className="hidden py-3 pr-4 text-tinta-2 md:table-cell">{p.estudios.includes("TODOS") ? "Todos" : p.estudios.map(nomeEst).join(", ") || "–"}</td>
                  <td className="py-3 pr-4">{p.vinculo === "freelancer" ? "Freelancer" : "Fixo"}</td>
                  <td className="py-3 pr-4">{pilula(p.ativo)}</td>
                  <td className="py-3 text-right"><Link href={`/estudios/equipe/${p.id}`} className="font-medium text-online hover:underline">{pode.estudios ? "Editar" : "Ver"}</Link></td>
                </tr>
              ))}
              {!vis.length && <tr><td colSpan={6} className="py-6 text-center text-tinta-3">Ninguém com esses filtros.</td></tr>}
            </tbody>
          </table>
        </div>
      </Cartao>
    </>
  );
}
