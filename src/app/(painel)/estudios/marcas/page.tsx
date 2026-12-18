import Link from "next/link";
import { Aviso, CabecalhoPagina, Cartao } from "@/components/ui";
import { agrupar, listarContas } from "@/lib/dados/contas";
import { listarMarcas, listarProfissionais } from "@/lib/dados/estudios";
import { AbasOperacao, acessoOperacao, linkPrimario, pilula } from "../comum";
import { sugerirGrupo } from "./sugestao";

export const metadata = { title: "Marcas da agenda · Vitrine Live" };

export default async function PaginaMarcas({ searchParams }: { searchParams: Promise<{ salvo?: string }> }) {
  const { pode } = await acessoOperacao();
  const [marcas, equipe, grupos] = await Promise.all([listarMarcas(), listarProfissionais(), listarContas().then(agrupar)]);
  const nomeGrupo = (k: string) => grupos.find((g) => g.chave === k)?.nome ?? k.split(":")[1];
  const semLigacao = marcas.filter((m) => m.ativo && !m.grupo).length;
  return (
    <>
      <CabecalhoPagina exportar={false} titulo="Estúdios e equipe" subtitulo="Marcas que agendam lives e a ligação de cada uma com os resultados."
        direita={pode.marcas && <Link href="/estudios/marcas/novo" className={linkPrimario}>+ Nova marca</Link>} />
      <AbasOperacao ativa="marcas" />
      {(await searchParams).salvo && <div className="mb-4"><Aviso>Marca salva.</Aviso></div>}
      {semLigacao > 0 && <div className="mb-4"><Aviso tom="alerta">{semLigacao} marca(s) ativa(s) sem ligação com o Cadastro de contas. Sem a ligação, as lives da agenda não se cruzam com os resultados do TikTok.</Aviso></div>}
      <Cartao>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-borda text-[11px] tracking-wider text-tinta-3 uppercase">
              <tr><th className="py-2.5 pr-4 font-medium">Marca</th><th className="py-2.5 pr-4 font-medium">Cadastro de contas</th><th className="hidden py-2.5 pr-4 font-medium md:table-cell">Account manager</th><th className="hidden py-2.5 pr-4 font-medium lg:table-cell">Lives/semana</th><th className="py-2.5 pr-4 font-medium">Situação</th><th className="py-2.5"><span className="sr-only">Ações</span></th></tr>
            </thead>
            <tbody className="divide-y divide-borda">
              {marcas.map((m) => {
                const sug = m.grupo ? "" : sugerirGrupo(m.nome, grupos);
                return (
                  <tr key={m.id}>
                    <td className="py-3 pr-4 font-medium text-tinta">{m.nome}</td>
                    <td className="py-3 pr-4">
                      {m.grupo ? <span className="text-tinta">{nomeGrupo(m.grupo)}</span>
                        : <span className="text-[#8a6200] dark:text-amarelo-friend">sem ligação{sug && <span className="text-tinta-3"> · sugestão: {nomeGrupo(sug)}</span>}</span>}
                    </td>
                    <td className="hidden py-3 pr-4 text-tinta-2 md:table-cell">{equipe.find((p) => p.id === m.accountManager)?.nome ?? "–"}</td>
                    <td className="num hidden py-3 pr-4 text-tinta-2 lg:table-cell">{m.frequenciaSemanal ?? "–"}</td>
                    <td className="py-3 pr-4">{pilula(m.ativo)}</td>
                    <td className="py-3 text-right"><Link href={`/estudios/marcas/${m.id}`} className="font-medium text-online hover:underline">{pode.marcas ? "Editar" : "Ver"}</Link></td>
                  </tr>
                );
              })}
              {!marcas.length && <tr><td colSpan={6} className="py-6 text-center text-tinta-3">Nenhuma marca cadastrada.</td></tr>}
            </tbody>
          </table>
        </div>
      </Cartao>
    </>
  );
}
