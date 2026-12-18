import type { Metadata } from "next";
import Link from "next/link";
import { exigirPermissao } from "@/lib/auth/sessao";
import { porCreator, resumo, serie } from "@/lib/dados/macro";
import { escopoPagina } from "@/lib/dados/escopo";
import { cobertura, publico } from "@/lib/dados/live";
import { fmt } from "@/lib/formato";
import { kpi, opcoesEvolucao, pontosEvolucao, valor } from "@/lib/kpi";
import { lerPeriodo, qsPeriodo } from "@/lib/periodo";
import { Cartao, PainelKpis } from "@/components/ui";
import { CabecalhoAnalise } from "@/components/cabecalho-analise";
import { GraficoEvolucao } from "@/components/graficos/evolucao";
import { PerfilPublico } from "@/components/painel-live";
import { DadosExportaveis } from "@/components/dados-exportaveis";

export const metadata: Metadata = { title: "Audiência e engajamento" };
type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function PaginaAudiencia({ searchParams }: { searchParams: SP }) {
  const usuario = await exigirPermissao("macro:ver");
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const { escopo, filtro } = await escopoPagina(usuario, sp);
  const [{ atual, anterior }, evol, creators, perfil, comPainel] = await Promise.all([
    resumo(periodo, escopo), serie(periodo, escopo), porCreator(periodo, escopo), publico(periodo, escopo), cobertura(periodo, escopo),
  ]);
  const k = (id: string) => kpi(id, atual, anterior);
  const ids = ["espectadores", "visualizacoes", "tempo_medio", "novos_seguidores", "taxa_comentarios"];
  const ranking = [...creators].sort((a, b) => b.espectadores - a.espectadores).slice(0, 10);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <CabecalhoAnalise titulo="Audiência e engajamento" subtitulo={<>Quem assiste, por quanto tempo e como interage · <span className="num">{periodo.rotulo}</span></>} periodo={periodo} filtro={filtro} semValores={!escopo.valores} />

      <PainelKpis titulo="Audiência" itens={[k("espectadores"), k("visualizacoes"), k("tempo_medio"), k("novos_seguidores")]} />
      <PainelKpis titulo="Engajamento" subtitulo="Por visualização, para comparar lives de tamanhos diferentes" itens={[k("seguidores_mil"), k("curtidas_vis"), k("taxa_comentarios"), k("taxa_compart")]} />

      <div className="grid gap-6 xl:grid-cols-5">
        <Cartao className="xl:col-span-3" titulo="Evolução" subtitulo={evol.grao === "dia" ? "Por dia" : "Por semana (segunda a domingo)"}>
          <GraficoEvolucao
            pontos={pontosEvolucao(evol.pontos, ids)}
            grao={evol.grao}
            opcoes={opcoesEvolucao(ids, { espectadores: "Espectadores", visualizacoes: "Visualizações", tempo_medio: "Tempo médio", novos_seguidores: "Seguidores", taxa_comentarios: "Comentários/vis." })}
          />
        </Cartao>
        <Cartao className="xl:col-span-2" titulo="Creators com mais audiência" subtitulo="Top 10 por espectadores no período">
          {ranking.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-[11px] tracking-wider text-tinta-3 uppercase">
                  <tr><th className="pb-2 font-medium">Creator</th><th className="pb-2 text-right font-medium">Espect.</th><th className="pb-2 text-right font-medium">Tempo méd.</th><th className="pb-2 text-right font-medium">Seguid.</th></tr>
                </thead>
                <tbody className="divide-y divide-grade">
                  {ranking.map((c) => (
                    <tr key={c.creator}>
                      <td className="max-w-40 truncate py-2 pr-2">
                        <Link href={`/lives?creator=${encodeURIComponent(c.creator)}&${qsPeriodo(periodo)}`} className="font-medium text-tinta hover:text-online hover:underline">{c.nome}</Link>
                      </td>
                      <td className="num py-2 text-right">{fmt(c.espectadores, "compacto")}</td>
                      <td className="num py-2 text-right">{fmt(valor("tempo_medio", c), "seg")}</td>
                      <td className="num py-2 text-right">{fmt(c.novos_seguidores, "int")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="py-10 text-center text-sm text-tinta-3">Sem lives no período.</p>}
        </Cartao>
      </div>

      <Cartao
        titulo="Perfil do público"
        subtitulo={<>Quem assiste e quem compra · Painel da LIVE, <span className="num">{fmt(comPainel, "int")} de {fmt(atual.lives, "int")}</span> lives do período</>}
      >
        <PerfilPublico linhas={perfil} />
        <DadosExportaveis
          titulo="Perfil do público"
          colunas={[
            { chave: "perfil", rotulo: "Perfil", formato: "texto" }, { chave: "dimensao", rotulo: "Dimensão", formato: "texto" },
            { chave: "categoria", rotulo: "Categoria", formato: "texto" }, { chave: "qtd", rotulo: "Quantidade (estimada)", formato: "int" },
            { chave: "parte", rotulo: "Parte", formato: "pct" },
          ]}
          linhas={perfil}
        />
      </Cartao>
    </div>
  );
}
