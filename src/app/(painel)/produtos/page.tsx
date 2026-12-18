import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { resumo } from "@/lib/dados/macro";
import { escopoPagina } from "@/lib/dados/escopo";
import { cobertura, produtos } from "@/lib/dados/live";
import { div, fmt } from "@/lib/formato";
import type { ItemKpi } from "@/lib/kpi";
import { lerPeriodo } from "@/lib/periodo";
import { Cartao, PainelKpis } from "@/components/ui";
import { CabecalhoAnalise } from "@/components/cabecalho-analise";
import { AvisoCobertura } from "@/components/painel-live";
import { TabelaDados } from "@/components/tabela-dados";

export const metadata: Metadata = { title: "Produtos" };
type SP = Promise<Record<string, string | string[] | undefined>>;

const item = (id: string, rotulo: string, valor: number | null, formato: ItemKpi["formato"], ajuda: string, rodape?: React.ReactNode): ItemKpi =>
  ({ id, rotulo, valor, anterior: null, formato, melhor: "neutro", ajuda, rodape, semComparacao: true });

export default async function PaginaProdutos({ searchParams }: { searchParams: SP }) {
  const usuario = await exigirPermissao("macro:ver");
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const { escopo, filtro } = await escopoPagina(usuario, sp);
  const [lista, comPainel, { atual }] = await Promise.all([produtos(periodo, escopo), cobertura(periodo, escopo), resumo(periodo, escopo)]);

  const gmv = lista.reduce((s, p) => s + p.gmv, 0);
  const itens = lista.reduce((s, p) => s + p.itens, 0);
  const vendidos = lista.filter((p) => p.itens > 0).length;
  const top10 = lista.slice(0, 10).reduce((s, p) => s + p.gmv, 0);
  const impressoes = lista.reduce((s, p) => s + p.impressoes, 0);
  const cliques = lista.reduce((s, p) => s + p.cliques, 0);

  const tabela = lista.map((p) => ({
    ...p,
    parte: div(p.gmv, gmv),
    gmv_min: div(p.gmv, p.min_fixado),
  }));

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <CabecalhoAnalise
        titulo="Produtos"
        subtitulo={<>O que vende nas lives e quanto rende cada minuto fixado · <span className="num">{periodo.rotulo}</span></>}
        periodo={periodo} filtro={filtro} semValores={!escopo.valores}
        comparacao={false}
      />
      <AvisoCobertura comPainel={comPainel} total={atual.lives} />

      <PainelKpis
        titulo="Resumo"
        subtitulo="Lives com Painel da LIVE coletado"
        itens={[
          item("prod_vendidos", "Produtos vendidos", vendidos, "int", "Produtos com ao menos um item vendido nas lives.", <>{fmt(lista.length, "int")} apresentados</>),
          item("prod_itens", "Itens vendidos", itens, "int", "Soma dos itens vendidos por produto."),
          item("prod_top10", "GMV dos 10 maiores", div(top10, gmv), "pct", "Concentração: parte do GMV nos 10 produtos que mais venderam.", fmt(top10, "brl")),
          item("prod_ctr", "CTR de produto", div(cliques, impressoes), "pct", "Cliques ÷ impressões de produto, somando todos os produtos."),
        ]}
      />

      <Cartao titulo="Ranking de produtos" subtitulo="Ordenado por GMV. Clique no título de uma coluna para reordenar.">
        <TabelaDados
          linhas={tabela}
          busca={["nome", "produto_id"]}
          ordemInicial={{ chave: "gmv", desc: true }}
          subtituloLinha="produto_id"
          vazio="Nenhum produto no período."
          colunas={[
            { chave: "nome", rotulo: "Produto", formato: "texto", fixa: true },
            { chave: "gmv", rotulo: "GMV", formato: "brl", barra: true },
            { chave: "parte", rotulo: "% do GMV", formato: "pct" },
            { chave: "itens", rotulo: "Itens", formato: "int" },
            { chave: "lives", rotulo: "Lives", formato: "int" },
            { chave: "impressoes", rotulo: "Impressões", formato: "compacto" },
            { chave: "cliques", rotulo: "Cliques", formato: "int" },
            { chave: "ctr", rotulo: "CTR", formato: "pct", ajuda: "Cliques ÷ impressões do produto" },
            { chave: "conversao", rotulo: "Conversão", formato: "pct", ajuda: "Conversão de clique em pedido, como o painel do TikTok calcula" },
            { chave: "carrinho", rotulo: "Carrinho", formato: "int", ajuda: "Adições ao carrinho" },
            { chave: "min_fixado", rotulo: "Min. fixado", formato: "int", ajuda: "Minutos em que o produto ficou fixado na tela" },
            { chave: "gmv_min", rotulo: "GMV/min fixado", formato: "brl2" },
          ]}
        />
      </Cartao>
    </div>
  );
}
