import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { porCreator, resumo } from "@/lib/dados/macro";
import { escopoPagina } from "@/lib/dados/escopo";
import { div, fmt, variacao } from "@/lib/formato";
import { lerPeriodo, qsPeriodo } from "@/lib/periodo";
import { FiltroPeriodo } from "@/components/filtro-periodo";
import { FiltroGrupo } from "@/components/filtro-grupo";
import { CabecalhoPagina, Cartao, MiniKpi } from "@/components/ui";
import { TabelaDados } from "@/components/tabela-dados";

export const metadata: Metadata = { title: "Creators" };

export default async function PaginaCreators({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const usuario = await exigirPermissao("macro:ver");
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const { escopo, filtro } = await escopoPagina(usuario, sp);
  const [linhas, { atual }] = await Promise.all([porCreator(periodo, escopo), resumo(periodo, escopo)]);

  const tabela = linhas.map((c) => ({
    creator: c.creator,
    nome: c.nome,
    lives: c.lives,
    horas: c.horas,
    gmv: c.gmv,
    var_gmv: variacao(c.gmv, c.gmv_anterior || null),
    parte: div(c.gmv, atual.gmv),
    gmv_hora: div(c.gmv, c.horas),
    gmv_live: div(c.gmv, c.lives),
    pct_venda: div(c.lives_com_venda, c.lives),
    conversao: div(c.clientes, c.espectadores),
    ctr: div(c.cliques_produto, c.visualizacoes),
    ctor: div(c.pedidos, c.cliques_produto),
    espectadores: c.espectadores,
    novos_seguidores: c.novos_seguidores,
    ultima_live: c.ultima_live,
  }));

  const semVenda = linhas.filter((c) => c.gmv === 0).length;
  const melhorHora = [...tabela].filter((c) => c.horas >= 3).sort((a, b) => (b.gmv_hora ?? 0) - (a.gmv_hora ?? 0))[0];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <CabecalhoPagina titulo="Creators" subtitulo={<>Desempenho por creator · <span className="num">{periodo.rotulo}</span></>} />
      <div className="flex flex-wrap items-center gap-3">
        <FiltroPeriodo de={periodo.de} ate={periodo.ate} preset={periodo.preset} />
        <FiltroGrupo filtro={filtro} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MiniKpi rotulo="Creators ativos" valor={linhas.length} formato="int" />
        <MiniKpi rotulo="GMV médio por creator" valor={div(atual.gmv, linhas.length)} formato="brl" />
        <MiniKpi rotulo="Creators sem venda no período" valor={semVenda} formato="int" />
        <div className="rounded-xl border border-borda bg-superficie px-4 py-3">
          <div className="truncate text-xs text-tinta-2">Maior GMV por hora (≥ 3 h no ar)</div>
          <div className="mt-1 truncate text-base font-semibold text-tinta">{melhorHora?.nome ?? "–"}</div>
          <div className="num text-xs text-tinta-2">{melhorHora ? fmt(melhorHora.gmv_hora, "brl") + "/h" : ""}</div>
        </div>
      </div>

      <Cartao titulo="Ranking de creators" subtitulo="Clique no cabeçalho para ordenar. Variação contra o período anterior de mesmo tamanho.">
        <TabelaDados
          linhas={tabela}
          busca={["nome", "creator"]}
          ordemInicial={{ chave: "gmv", desc: true }}
          subtituloLinha="creator"
          linkPara={{ base: "/lives?creator=", campo: "creator", extra: `&${qsPeriodo(periodo)}` }}
          linkRotulo="Lives"
          colunas={[
            { chave: "nome", rotulo: "Creator", formato: "texto", fixa: true },
            { chave: "gmv", rotulo: "GMV", formato: "brl", barra: true },
            { chave: "var_gmv", rotulo: "Var.", formato: "variacao", ajuda: "GMV contra o período anterior" },
            { chave: "parte", rotulo: "% do total", formato: "pct" },
            { chave: "lives", rotulo: "Lives", formato: "int" },
            { chave: "horas", rotulo: "Horas", formato: "horas" },
            { chave: "gmv_hora", rotulo: "GMV/hora", formato: "brl" },
            { chave: "gmv_live", rotulo: "GMV/live", formato: "brl" },
            { chave: "pct_venda", rotulo: "Lives c/ venda", formato: "pct" },
            { chave: "conversao", rotulo: "Conversão", formato: "pct2", ajuda: "Compradores ÷ espectadores" },
            { chave: "ctr", rotulo: "CTR", formato: "pct", ajuda: "Cliques no produto ÷ visualizações" },
            { chave: "ctor", rotulo: "CTOR", formato: "pct", ajuda: "Pedidos ÷ cliques no produto" },
            { chave: "espectadores", rotulo: "Espectadores", formato: "int" },
            { chave: "novos_seguidores", rotulo: "Novos seguidores", formato: "int" },
            { chave: "ultima_live", rotulo: "Última live", formato: "data" },
          ]}
        />
      </Cartao>
    </div>
  );
}
