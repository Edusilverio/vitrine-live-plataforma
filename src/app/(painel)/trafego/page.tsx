import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { resumo } from "@/lib/dados/macro";
import { escopoPagina } from "@/lib/dados/escopo";
import { cobertura, gmvMax, seguidores, trafego } from "@/lib/dados/live";
import { div, fmt } from "@/lib/formato";
import type { ItemKpi } from "@/lib/kpi";
import { lerPeriodo } from "@/lib/periodo";
import { Aviso, Cartao, PainelKpis } from "@/components/ui";
import { CabecalhoAnalise } from "@/components/cabecalho-analise";
import { DadosExportaveis } from "@/components/dados-exportaveis";
import { AvisoCobertura, BlocoSeguidores, ComparacaoGmvMax, TabelaCanais } from "@/components/painel-live";

export const metadata: Metadata = { title: "Tráfego e anúncios" };
type SP = Promise<Record<string, string | string[] | undefined>>;

const item = (id: string, rotulo: string, valor: number | null, formato: ItemKpi["formato"], ajuda: string, rodape?: React.ReactNode): ItemKpi =>
  ({ id, rotulo, valor, anterior: null, formato, melhor: "neutro", ajuda, rodape, semComparacao: true });

export default async function PaginaTrafego({ searchParams }: { searchParams: SP }) {
  const usuario = await exigirPermissao("macro:ver");
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const { escopo, filtro } = await escopoPagina(usuario, sp);
  const [canais, grupos, max, comPainel, { atual }] = await Promise.all([
    trafego(periodo, escopo), seguidores(periodo, escopo), gmvMax(periodo, escopo), cobertura(periodo, escopo), resumo(periodo, escopo),
  ]);

  const principais = canais.filter((c) => !c.canal_pai);
  const gmvCanais = principais.reduce((s, c) => s + c.gmv, 0);
  const topo = [...principais].sort((a, b) => b.gmv - a.gmv)[0];
  const gmvGrupos = grupos.reduce((s, g) => s + g.gmv, 0);
  const naoSeg = grupos.find((g) => g.grupo === "Não seguidores");
  const com = max.find((m) => m.gmv_max);
  const gmvLives = max.reduce((s, m) => s + m.gmv, 0);
  const custo = max.reduce((s, m) => s + m.custo_ads, 0);
  const livesComCusto = max.reduce((s, m) => s + m.lives_com_custo, 0);
  const gmvComCusto = max.reduce((s, m) => s + m.gmv_com_custo, 0);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <CabecalhoAnalise
        titulo="Tráfego e anúncios"
        subtitulo={<>De onde vem o público que compra, e o efeito do GMV Max · <span className="num">{periodo.rotulo}</span></>}
        periodo={periodo} filtro={filtro} semValores={!escopo.valores}
        comparacao={false}
      />
      <AvisoCobertura comPainel={comPainel} total={atual.lives} />

      <PainelKpis
        titulo="Resumo"
        subtitulo="Lives com Painel da LIVE coletado"
        itens={[
          item("gmv_painel", "GMV analisado", gmvLives, "brl", "GMV das lives que já têm o Painel da LIVE coletado.", <>{fmt(comPainel, "int")} lives</>),
          item("canal_topo", "Maior canal de GMV", div(topo?.gmv, gmvCanais), "pct", "Parte do GMV vinda do canal que mais vendeu.", topo?.canal),
          item("nao_seg", "GMV de não seguidores", div(naoSeg?.gmv, gmvGrupos), "pct", "Parte do GMV comprada por quem não segue o perfil: aquisição de público novo."),
          item("gmv_max", "GMV de lives com GMV Max", div(com?.gmv, gmvLives), "pct", "Parte do GMV em lives impulsionadas pelo GMV Max.", <>{fmt(com?.lives ?? 0, "int")} lives</>),
        ]}
      />

      <Cartao titulo="Origem do tráfego" subtitulo="GMV e visualizações por canal de entrada na live. Clique num canal para ver os subcanais.">
        <TabelaCanais linhas={canais} />
        <DadosExportaveis
          titulo="Origem do tráfego"
          colunas={[
            { chave: "canal_pai", rotulo: "Canal principal", formato: "texto" }, { chave: "canal", rotulo: "Canal", formato: "texto" },
            { chave: "lives", rotulo: "Lives", formato: "int" }, { chave: "gmv", rotulo: "GMV", formato: "brl" },
            { chave: "impressoes", rotulo: "Impressões", formato: "int" }, { chave: "visualizacoes", rotulo: "Visualizações", formato: "int" },
          ]}
          linhas={canais.map((c) => ({ ...c, canal_pai: c.canal_pai ?? c.canal, canal: c.canal_pai ? c.canal : "(total do canal)" }))}
        />
      </Cartao>

      <div className="grid gap-6 xl:grid-cols-5">
        <Cartao className="min-w-0 xl:col-span-3" titulo="Seguidores × não seguidores" subtitulo="Quem comprou, pela relação com o perfil">
          <BlocoSeguidores linhas={grupos} />
        </Cartao>
        <Cartao className="min-w-0 xl:col-span-2" titulo="Efeito do GMV Max" subtitulo="Lives com e sem o anúncio automático do TikTok Shop">
          <ComparacaoGmvMax linhas={max} />
          <p className="mt-3 text-xs text-tinta-3">Comparação descritiva: lives com GMV Max costumam ser de contas e horários diferentes, então a diferença não é só efeito do anúncio.</p>
        </Cartao>
      </div>

      <Cartao titulo="Investimento e ROI de anúncios">
        {livesComCusto > 0 ? (
          <div className="grid gap-6 sm:grid-cols-3">
            <div><p className="text-sm text-tinta-2">Investimento em anúncios</p><p className="num mt-1 text-2xl font-semibold text-online">{fmt(custo, "brl")}</p></div>
            <div><p className="text-sm text-tinta-2">ROI (GMV ÷ investimento)</p><p className="num mt-1 text-2xl font-semibold text-online">{fmt(div(gmvComCusto, custo), "dec1")}×</p></div>
            <div><p className="text-sm text-tinta-2">Lives com investimento lido</p><p className="num mt-1 text-2xl font-semibold text-online">{fmt(livesComCusto, "int")}</p></div>
          </div>
        ) : (
          <Aviso>
            Em construção. O investimento em anúncios e o ROI do GMV Max ainda não são lidos pela extração: esses dois cards não estão marcados na
            lâmina de GMV do Painel da LIVE. Assim que a coleta passar a trazê-los, este bloco mostra investimento e ROI sem mudança na tela.
          </Aviso>
        )}
      </Cartao>
    </div>
  );
}
