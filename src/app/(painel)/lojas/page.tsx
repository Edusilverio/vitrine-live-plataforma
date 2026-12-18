import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { exigirPermissao } from "@/lib/auth/sessao";
import { lojas } from "@/lib/dados/lojas";
import { div, fmt } from "@/lib/formato";
import { fmtData, lerPeriodo } from "@/lib/periodo";
import { FiltroPeriodo } from "@/components/filtro-periodo";
import { Aviso, CabecalhoPagina, Cartao, CartaoKpi } from "@/components/ui";
import { TabelaDados } from "@/components/tabela-dados";
import { GraficoOrigemLojas } from "@/components/graficos/origem-lojas";

export const metadata: Metadata = { title: "Lojas" };

export default async function PaginaLojas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const usuario = await exigirPermissao("macro:ver");
  // Lojas mostra a marca inteira no TikTok Shop (sem filtro por shopping): só para quem tem a página liberada.
  if (!usuario.verLojas || !usuario.verValores) redirect("/sem-acesso");
  const periodo = lerPeriodo(await searchParams);
  const dados = await lojas(periodo);
  const L = dados.lojas;

  const t = L.reduce(
    (s, l) => ({
      gmv: s.gmv + l.gmv, live: s.live + l.gmv_live, video: s.video + l.gmv_video, cartao: s.cartao + l.gmv_cartao,
      afiliados: s.afiliados + l.gmv_afiliados, real: s.real + l.gmv_real, reembolsos: s.reembolsos + l.reembolsos,
    }),
    { gmv: 0, live: 0, video: 0, cartao: 0, afiliados: 0, real: 0, reembolsos: 0 },
  );

  const origem = L.slice(0, 15).map((l) => ({
    loja: l.loja, gmv: l.gmv, gmv_live: l.gmv_live, gmv_video: l.gmv_video, gmv_cartao: l.gmv_cartao,
    outros: Math.max(0, l.gmv - l.gmv_live - l.gmv_video - l.gmv_cartao),
  }));

  const linhas = L.map((l) => ({
    loja: l.loja,
    gmv: l.gmv,
    gmv_real: l.gmv_real,
    gmv_live: l.gmv_live,
    share_live: div(l.gmv_live, l.gmv),
    gmv_video: l.gmv_video,
    gmv_cartao: l.gmv_cartao,
    afiliados: div(l.gmv_afiliados, l.gmv),
    reembolso: div(l.reembolsos, l.gmv),
    itens: l.itens,
    conversao: l.conversao,
  }));

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <CabecalhoPagina
        titulo="Lojas"
        subtitulo="Resultado total das lojas no TikTok Shop (todas as origens, não só lives)"
      />
      {dados.fonte === "diario" && <FiltroPeriodo de={periodo.de} ate={periodo.ate} preset={periodo.preset} />}

      {dados.fonte === "export" && (
        <Aviso tom="alerta">
          A carga diária das lojas ainda está sendo feita. Até lá, esta página mostra o export de período mais recente:{" "}
          <b className="num">{fmtData(dados.de!)} a {fmtData(dados.ate!)}</b>. O filtro de período volta a valer assim que a{" "}
          <code>vw_shop_diario</code> tiver dados.
        </Aviso>
      )}
      {dados.fonte === "vazio" && <Aviso tom="alerta">Ainda não há dados de lojas no BigQuery.</Aviso>}

      {L.length > 0 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <CartaoKpi rotulo="GMV das lojas" valor={t.gmv} formato="brl" destaque rodape={<span className="num">{L.length} lojas no período</span>} />
            <CartaoKpi rotulo="GMV Real" valor={t.real} formato="brl" ajuda="GMV da loja sem a parte vendida por afiliados (GMV − GMV de afiliados)"
              rodape={<span className="num">{fmt(div(t.afiliados, t.gmv), "pct")} veio de afiliados</span>} />
            <CartaoKpi rotulo="GMV de LIVE" valor={t.live} formato="brl"
              rodape={<span className="num">{fmt(div(t.live, t.gmv), "pct")} do GMV das lojas</span>} />
            <CartaoKpi rotulo="Taxa de reembolso" valor={div(t.reembolsos, t.gmv)} formato="pct"
              rodape={<span className="num">{fmt(t.reembolsos, "brl")} reembolsados</span>} />
          </div>

          <Cartao titulo="De onde vem o GMV" subtitulo="As 15 maiores lojas, por origem da venda. Passe o mouse para ver os valores.">
            <GraficoOrigemLojas dados={origem} />
          </Cartao>

          <Cartao titulo="Todas as lojas">
            <TabelaDados
              linhas={linhas}
              busca={["loja"]}
              ordemInicial={{ chave: "gmv", desc: true }}
              colunas={[
                { chave: "loja", rotulo: "Loja", formato: "texto", fixa: true },
                { chave: "gmv", rotulo: "GMV", formato: "brl", barra: true },
                { chave: "gmv_real", rotulo: "GMV Real", formato: "brl", ajuda: "GMV − afiliados" },
                { chave: "gmv_live", rotulo: "GMV LIVE", formato: "brl" },
                { chave: "share_live", rotulo: "% LIVE", formato: "pct" },
                { chave: "gmv_video", rotulo: "GMV vídeo", formato: "brl" },
                { chave: "gmv_cartao", rotulo: "GMV vitrine", formato: "brl" },
                { chave: "afiliados", rotulo: "% afiliados", formato: "pct" },
                { chave: "reembolso", rotulo: "% reembolso", formato: "pct" },
                { chave: "itens", rotulo: "Itens", formato: "int" },
                { chave: "conversao", rotulo: "Conversão", formato: "pct2" },
              ]}
            />
          </Cartao>
          <p className="text-xs text-tinta-3">
            As lojas ainda não estão ligadas aos creators das lives: essa ligação (de-para loja × creator × marca × campanha) é o próximo cadastro a criar.
          </p>
        </>
      )}
    </div>
  );
}
