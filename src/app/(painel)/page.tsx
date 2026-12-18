import type { Metadata } from "next";
import { attrKpi } from "@/lib/exportar";
import Link from "next/link";
import { exigirPermissao } from "@/lib/auth/sessao";
import { atualizacao, porCreator, resumo, serie } from "@/lib/dados/macro";
import { escopoPagina } from "@/lib/dados/escopo";
import { gmvPorFonte, totalLojas, videos } from "@/lib/dados/fontes";
import { div, fmt } from "@/lib/formato";
import { kpi, opcoesEvolucao, pontosEvolucao, valor, type ItemKpi } from "@/lib/kpi";
import { lerPeriodo, qsPeriodo } from "@/lib/periodo";
import { Cartao, KpiDestaque, PainelKpis, Variacao } from "@/components/ui";
import { GmvFontes } from "@/components/gmv-fontes";
import { CabecalhoAnalise } from "@/components/cabecalho-analise";
import { GraficoEvolucao } from "@/components/graficos/evolucao";
import { Funil } from "@/components/funil";
import { RankingCreators } from "@/components/ranking-creators";
import { Atualizacao } from "@/components/atualizacao";

export const metadata: Metadata = { title: "Visão geral" };

type SP = Promise<Record<string, string | string[] | undefined>>;

// Home executiva: responde em poucos segundos "quanto vendemos, qual o volume, estamos mais eficientes,
// quem puxa o resultado". O detalhe fica nas páginas de Vendas, Audiência e Eficiência.
export default async function VisaoGeral({ searchParams }: { searchParams: SP }) {
  const usuario = await exigirPermissao("macro:ver");
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const { escopo, filtro } = await escopoPagina(usuario, sp);
  const qs = qsPeriodo(periodo);

  // Lojas: total de todas as origens, sem recorte por conta (o export da loja não traz o @). Só sem filtro e para quem vê lojas.
  const mostraLojas = escopo.todos && !filtro.valor && usuario.verLojas && escopo.valores;
  const [{ atual, anterior }, evol, creators, atu, fontes, vid, shop] = await Promise.all([
    resumo(periodo, escopo),
    serie(periodo, escopo),
    porCreator(periodo, escopo),
    atualizacao(),
    gmvPorFonte(periodo, escopo),
    videos(periodo, escopo),
    mostraLojas ? totalLojas(periodo) : Promise.resolve(null),
  ]);

  const k = (id: string, extra?: Partial<ItemKpi>) => kpi(id, atual, anterior, extra);
  const concentracao = div(creators.slice(0, 5).reduce((s, c) => s + c.gmv, 0), atual.gmv);
  const ids = ["gmv", "gmv_hora", "lives", "horas", "pedidos"];

  // GMV de todas as fontes (Análise de produto: lives + vídeos + vitrine das contas da agência).
  const F = fontes.atual, Fa = fontes.anterior;
  const item = (id: string, rotulo: string, v: number | null, ant: number | null, formato: ItemKpi["formato"], ajuda: string, extra: Partial<ItemKpi> = {}): ItemKpi =>
    ({ id, rotulo, valor: v, anterior: ant, formato, melhor: "maior", ajuda, ...extra });
  const ateFontes = fontes.ate && fontes.ate < periodo.ate ? fontes.ate.split("-").reverse().slice(0, 2).join("/") : null;
  const gmvTotal = item("gmv_total", "GMV total (todas as fontes)", F.gmv, Fa.gmv, "brl",
    "GMV atribuído às contas da agência somando lives, vídeos e vitrine (Análise de produto do TikTok Shop). Data da venda.",
    { rodape: <>lives + vídeos + vitrine{ateFontes ? ` · até ${ateFontes}` : ""}</> });
  const foraBase = fontes.foraBase.slice(0, 3).map((c) => c.nome || c.conta).join(", ");
  const notaFontes = F.gmv_live_fora_base > 0 ? (
    <>Inclui {fmt(F.gmv_live_fora_base, "brl")} em lives de contas que não vêm no export de lives do TikTok ({foraBase}{fontes.foraBase.length > 3 ? " e outras" : ""}).
      Por isso o GMV de lives aqui é maior que o da base de lives, usada em GMV por hora, número de lives e horas.</>
  ) : <>Vendas por data da compra. A base de lives (GMV por hora, lives, horas) conta pela data da live.</>;

  const V = vid.atual, Va = vid.anterior;
  const kpisVideo: ItemKpi[] = [
    item("v_views", "Visualizações de vídeo", V.visualizacoes, Va.visualizacoes, "compacto", "Visualizações dos vídeos das contas no período", { rodape: <>{fmt(V.contas, "int")} contas com vídeo</> }),
    // GMV de vídeo = o mesmo do detalhamento por fonte (Análise de produto), para a tela ter um número só.
    item("v_gmv", "GMV de vídeo", F.gmv_video, Fa.gmv_video, "brl", "GMV atribuído aos vídeos das contas (o mesmo do GMV por fonte)"),
    item("v_gpm", "GMV por mil visualizações", div(F.gmv_video * 1000, V.visualizacoes), div(Fa.gmv_video * 1000, Va.visualizacoes), "brl2", "GMV de vídeo ÷ visualizações × 1.000"),
    item("v_vendem", "Vídeos com venda", V.videos_com_venda, Va.videos_com_venda, "int", "Vídeos que geraram GMV no período", { rodape: <>de {fmt(V.videos, "int")} com visualização</> }),
  ];
  const L = shop?.atual, La = shop?.anterior;
  const kpisLojas: ItemKpi[] = L && La ? [
    item("l_gmv", "GMV das lojas", L.gmv, La.gmv, "brl", "Tudo o que as lojas venderam no TikTok Shop, de todas as origens (não só a agência)", { rodape: <>{fmt(L.lojas, "int")} lojas com venda</> }),
    item("l_real", "GMV Real", L.gmv_real, La.gmv_real, "brl", "GMV das lojas sem a parte vendida por afiliados", { rodape: <>{fmt(div(L.gmv_afiliados, L.gmv), "pct")} veio de afiliados</> }),
    item("l_agencia", "Parte da agência", div(F.gmv, L.gmv), div(Fa.gmv, La.gmv), "pct", "GMV total da agência ÷ GMV das lojas (as lojas incluem vendas de fora da agência)"),
    item("l_reemb", "Taxa de reembolso", div(L.reembolsos, L.gmv), div(La.reembolsos, La.gmv), "pct", "Reembolsos ÷ GMV das lojas", { melhor: "menor", rodape: <>{fmt(L.reembolsos, "brl")} reembolsados</> }),
  ] : [];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6" data-exportar-pagina="Visão geral">
      <CabecalhoAnalise
        titulo={`Olá, ${usuario.nome.split(" ")[0]}!`}
        subtitulo={<>Visão executiva do live commerce da Vitrine Live · <span className="num">{periodo.rotulo}</span></>}
        periodo={periodo} filtro={filtro} semValores={!escopo.valores}
        direita={<Atualizacao atualizadoEm={atu.atualizado_em} />}
      />

      {/* 1ª dobra: resultado + volume */}
      <div className="grid gap-4 xl:grid-cols-12 xl:items-start">
        <section className="relative rounded-2xl bg-marca p-6 text-white xl:col-span-6" aria-label="Resultados do período">
          <h2 className="text-xs font-medium tracking-[0.16em] text-baby/70 uppercase">Resultados do período</h2>
          {/* Dois números lado a lado, com divisória: cada um encolhe na própria coluna em vez de encostar no outro. */}
          <div className="mt-4 grid gap-6 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-white/15 [&>*]:min-w-0 sm:[&>*:first-child]:pr-6 sm:[&>*:last-child]:pl-6">
            <KpiDestaque grande item={gmvTotal} />
            <KpiDestaque item={k("gmv_hora", { rotulo: "GMV por hora ao vivo", rodape: <>{fmt(valor("gmv_live", atual), "brl")}/live</> })} />
          </div>
          <GmvFontes
            total={F.gmv}
            nota={notaFontes}
            fontes={[
              { id: "live", rotulo: "Lives", valor: F.gmv_live, anterior: Fa.gmv_live, ajuda: "vendas atribuídas às lives das contas, inclusive compras feitas depois da live a partir dela. Inclui contas que não vêm no export de lives." },
              { id: "video", rotulo: "Vídeos", valor: F.gmv_video, anterior: Fa.gmv_video, ajuda: "vendas atribuídas aos vídeos publicados pelas contas, de qualquer data de publicação." },
              { id: "cartao", rotulo: "Vitrine", valor: F.gmv_cartao, anterior: Fa.gmv_cartao, ajuda: "vendas feitas pela vitrine do perfil (cartão de produto), fora de live e vídeo." },
            ]}
          />
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"><div className="absolute -right-16 -bottom-16 size-48 rounded-full border-[28px] border-livestream/10" /></div>
        </section>

        <section className="rounded-2xl border border-borda bg-superficie p-6 xl:col-span-6" aria-label="Volume da operação">
          <h2 className="text-xs font-medium tracking-[0.16em] text-tinta-3 uppercase">Volume da operação</h2>
          <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-3 sm:divide-x sm:divide-grade">
            {[
              k("lives", { rodape: <>{fmt(atual.creators, "int")} contas com live</> }),
              k("horas", { rodape: <>{fmt(valor("duracao_live", atual), "horas")}/live</> }),
              k("pedidos", { rodape: <>{fmt(atual.itens, "int")} itens</> }),
            ].map((i) => (
              <div key={i.id} {...attrKpi({ rotulo: i.rotulo, valor: i.valor, anterior: i.anterior, formato: i.formato })} className="min-w-0 sm:pl-5 sm:first:pl-0">
                <div className="text-sm text-tinta-2" title={i.ajuda}>{i.rotulo}</div>
                <div className="num mt-2 text-[clamp(24px,2vw,30px)] leading-none font-semibold text-online">{fmt(i.valor, i.formato)}</div>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-2 text-xs">
                  <Variacao atual={i.valor} anterior={i.anterior} melhor={i.melhor} compacta />
                  <span className="num text-tinta-3">{i.rodape}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Outras frentes: vídeo e loja */}
      <div className={"grid gap-6 " + (kpisLojas.length ? "xl:grid-cols-2" : "")}>
        <PainelKpis titulo="Vídeos" subtitulo="Conteúdo em vídeo das contas no período" colunas={kpisLojas.length ? 2 : 4} itens={kpisVideo} />
        {kpisLojas.length > 0 && (
          <PainelKpis
            titulo="Lojas · todas as origens"
            subtitulo="O que as lojas venderam no total, dentro e fora da agência"
            colunas={2}
            itens={kpisLojas}
            acao={<Link href={`/lojas?${qs}`} className="text-sm font-medium text-online hover:underline">Detalhar →</Link>}
          />
        )}
      </div>

      {/* Evolução + funil */}
      <div className="grid gap-6 xl:grid-cols-3">
        <Cartao className="xl:col-span-2" titulo="Evolução das lives" subtitulo={<>{evol.grao === "dia" ? "Por dia" : "Por semana (segunda a domingo)"}, pela data da live · base de lives</>}>
          <GraficoEvolucao
            pontos={pontosEvolucao(evol.pontos, ids)}
            grao={evol.grao}
            opcoes={opcoesEvolucao(ids, { gmv: "GMV de lives", gmv_hora: "GMV/hora", lives: "Lives", horas: "Horas", pedidos: "Pedidos" })}
          />
        </Cartao>
        <Cartao
          titulo="Funil de conversão"
          subtitulo="Da audiência ao pedido"
          acao={<Link href={`/vendas?${qs}`} className="text-sm font-medium text-online hover:underline">Detalhar →</Link>}
        >
          <Funil a={atual} b={anterior} />
        </Cartao>
      </div>

      {/* Quem puxa o resultado + onde aprofundar */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Cartao
          titulo="Top contas por GMV de live"
          subtitulo={concentracao !== null ? <>Os 5 maiores somam <b className="num text-tinta">{fmt(concentracao, "pct")}</b> do GMV de lives</> : undefined}
          acao={<Link href={`/creators?${qs}`} className="rounded-lg border border-borda px-3 py-1.5 text-sm font-medium text-online hover:bg-fundo">Ver todos</Link>}
        >
          <RankingCreators creators={creators} total={atual.gmv} periodo={periodo} limite={5} />
        </Cartao>

        <Cartao titulo="Indicadores detalhados" subtitulo="Cada área com os números completos e a evolução">
          <ul className="divide-y divide-grade">
            {[
              { href: "/vendas", titulo: "Vendas e conversão", itens: [k("conversao"), k("gmv_cliente")] },
              { href: "/audiencia", titulo: "Audiência e engajamento", itens: [k("espectadores"), k("tempo_medio")] },
              { href: "/operacao", titulo: "Eficiência operacional", itens: [k("pct_com_venda"), k("duracao_live")] },
            ].map((a) => (
              <li key={a.href}>
                <Link href={`${a.href}?${qs}`} className="group flex items-center gap-4 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-tinta group-hover:text-online">{a.titulo}</div>
                    <div className="mt-1.5 grid grid-cols-2 gap-4">
                      {a.itens.map((i) => (
                        <div key={i.id} className="min-w-0">
                          <div className="truncate text-xs text-tinta-3">{i.rotulo}</div>
                          <div className="flex items-baseline gap-2">
                            <span className="num text-lg font-semibold text-online">{fmt(i.valor, i.formato)}</span>
                            <Variacao atual={i.valor} anterior={i.anterior} melhor={i.melhor} compacta />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <span aria-hidden className="text-xl text-tinta-3 transition group-hover:translate-x-0.5 group-hover:text-online">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>
    </div>
  );
}
