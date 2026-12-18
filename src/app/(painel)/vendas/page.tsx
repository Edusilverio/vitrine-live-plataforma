import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { resumo, serie } from "@/lib/dados/macro";
import { escopoPagina } from "@/lib/dados/escopo";
import { fmt } from "@/lib/formato";
import { kpi, opcoesEvolucao, pontosEvolucao, type ItemKpi } from "@/lib/kpi";
import { lerPeriodo } from "@/lib/periodo";
import { Cartao, PainelKpis } from "@/components/ui";
import { CabecalhoAnalise } from "@/components/cabecalho-analise";
import { GraficoEvolucao } from "@/components/graficos/evolucao";
import { Funil } from "@/components/funil";

export const metadata: Metadata = { title: "Vendas e conversão" };
type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function PaginaVendas({ searchParams }: { searchParams: SP }) {
  const usuario = await exigirPermissao("macro:ver");
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const { escopo, filtro } = await escopoPagina(usuario, sp);
  const [{ atual, anterior }, evol] = await Promise.all([resumo(periodo, escopo), serie(periodo, escopo)]);
  const k = (id: string, extra?: Partial<ItemKpi>) => kpi(id, atual, anterior, extra);
  const ids = ["gmv", "pedidos", "gmv_cliente", "conversao", "ctr", "ctor"];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <CabecalhoAnalise titulo="Vendas e conversão" subtitulo={<>Quanto as lives venderam e como a audiência vira pedido · <span className="num">{periodo.rotulo}</span></>} periodo={periodo} filtro={filtro} semValores={!escopo.valores} />

      <PainelKpis
        titulo="Vendas"
        itens={[
          k("gmv", { rodape: <>direto {fmt(atual.gmv_direto, "brl")}</> }),
          k("pedidos"),
          k("itens"),
          k("clientes"),
          k("gmv_cliente"),
          k("ticket_item"),
          k("gmv_live"),
          k("gpm"),
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <PainelKpis
          titulo="Conversão"
          colunas={2}
          itens={[k("conversao"), k("ctr"), k("ctor"), k("ctr_impressao"), k("pct_com_venda", { rodape: <>{fmt(atual.lives_com_venda, "int")} de {fmt(atual.lives, "int")}</> }), k("gmv_direto")]}
        />
        <Cartao className="xl:col-span-2" titulo="Funil completo" subtitulo="Da vitrine de produtos ao pedido pago">
          <Funil a={atual} b={anterior} detalhado />
        </Cartao>
      </div>

      <Cartao titulo="Evolução" subtitulo={evol.grao === "dia" ? "Por dia" : "Por semana (segunda a domingo)"}>
        <GraficoEvolucao
          pontos={pontosEvolucao(evol.pontos, ids)}
          grao={evol.grao}
          opcoes={opcoesEvolucao(ids, { gmv: "GMV", gmv_cliente: "GMV/comprador", conversao: "Conversão", ctr: "CTR", ctor: "CTOR" })}
        />
      </Cartao>
    </div>
  );
}
