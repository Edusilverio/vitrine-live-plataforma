import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { escopoPagina } from "@/lib/dados/escopo";
import { chaveGrupo, listarContas, lerChave, type Conta } from "@/lib/dados/contas";
import { porContaEPeriodo, somar, type AgregadoConta } from "@/lib/dados/macro";
import { div, variacao } from "@/lib/formato";
import { kpi, valor, type ItemKpi } from "@/lib/kpi";
import type { Agregado } from "@/lib/metricas";
import { hojeSP, lerPeriodo, qsPeriodo } from "@/lib/periodo";
import { lerSituacao, SITUACOES, type Situacao } from "@/lib/situacao";
import { Aviso, Cartao, PainelKpis } from "@/components/ui";
import { CabecalhoAnalise } from "@/components/cabecalho-analise";
import { FiltroSituacao } from "@/components/filtro-situacao";
import { TabelaDados, type Coluna } from "@/components/tabela-dados";

export const metadata: Metadata = { title: "Carteira de contas" };
type SP = Promise<Record<string, string | string[] | undefined>>;

type Grupo = { chave: string; nome: string; sub?: string; contas: Conta[]; a: Agregado[]; b: Agregado[] };

// Sem permissão de valores: soma vazia daria R$ 0; campos monetários viram NaN ("–").
const MONETARIO = /^(gmv|custo_ads|ticket|gpm|aov)/;
const semR = (a: Agregado): Agregado => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, MONETARIO.test(k) ? NaN : v])) as Agregado;

const dias = (de: string, ate: string) => Math.max(0, Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000));

export default async function PaginaCarteira({ searchParams }: { searchParams: SP }) {
  const usuario = await exigirPermissao("macro:ver");
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const situacao = lerSituacao(sp.contas);
  const { escopo, filtro } = await escopoPagina(usuario, sp);
  const [dados, contas] = await Promise.all([porContaEPeriodo(periodo, escopo), listarContas()]);
  const hoje = hojeSP();

  // Nível do relatório: um shopping/marca escolhido → suas lojas; "marca" → cada marca; senão → cada shopping.
  const escolhido = lerChave(filtro.valor);
  const nivel = escolhido ? "loja" : filtro.valor === "marca" ? "marca" : "shopping";

  // Carteira = contas do recorte (escopo do usuário ∩ filtro) que já tinham começado até o fim do período.
  const noEscopo = escopo.todos ? null : new Set(escopo.creators);
  const carteira = contas.filter((c) => (!noEscopo || noEscopo.has(c.conta)) && (!c.primeira || c.primeira <= periodo.ate));
  const porConta = new Map<string, { a?: AgregadoConta; b?: AgregadoConta }>();
  for (const d of dados) {
    const x = porConta.get(d.creator) ?? {};
    if (d.per === "atual") x.a = d; else x.b = d;
    porConta.set(d.creator, x);
  }
  const ativa = (c: Conta) => (porConta.get(c.conta)?.a?.lives ?? 0) > 0;
  const ativaAntes = (c: Conta) => (porConta.get(c.conta)?.b?.lives ?? 0) > 0;
  const passa = (c: Conta, s: Situacao = situacao) => s === "todas" || (s === "ativas") === ativa(c);
  const contagem = Object.fromEntries(SITUACOES.map((s) => [s.id, carteira.filter((c) => passa(c, s.id)).length])) as Record<Situacao, number>;

  const chaveDe = (c: Conta): { chave: string; nome: string; sub?: string } | null => {
    if (nivel === "loja") return { chave: c.conta, nome: c.nome ?? c.conta, sub: c.conta };
    if (c.segmento && c.grupo) {
      if (c.segmento === nivel) return { chave: chaveGrupo(c.segmento, c.grupo), nome: c.grupo };
      if (filtro.valor === "" && c.segmento === "marca") return { chave: "marca", nome: "Marcas (todas, sem shopping)" };
      return null;
    }
    return filtro.valor === "" ? { chave: "conferir", nome: "Contas a conferir" } : null;
  };

  // Agrupa a carteira; métricas somam só as contas que passam no filtro de situação.
  const grupos = new Map<string, Grupo>();
  for (const c of carteira) {
    const k = chaveDe(c);
    if (!k) continue;
    const g = grupos.get(k.chave) ?? { ...k, contas: [], a: [], b: [] };
    g.contas.push(c);
    if (passa(c)) {
      const x = porConta.get(c.conta);
      if (x?.a) g.a.push(x.a);
      if (x?.b) g.b.push(x.b);
    }
    grupos.set(k.chave, g);
  }
  const visiveis = [...grupos.values()].filter((g) => g.contas.some((c) => passa(c)));
  const soma = (l: Agregado[]) => (escopo.valores ? somar(l) : semR(somar(l)));
  const total = { atual: soma(visiveis.flatMap((g) => g.a)), anterior: soma(visiveis.flatMap((g) => g.b)) };

  const tabela = visiveis.map((g) => {
    const atual = soma(g.a), anterior = soma(g.b);
    const nAtivas = g.contas.filter(ativa).length;
    const c = g.contas[0];
    const loja = nivel === "loja";
    return {
      chave: g.chave,
      nome: g.nome,
      sub: g.sub ?? `${nAtivas} de ${g.contas.length} ${g.contas.length === 1 ? "conta" : "contas"} com live`,
      carteira: g.contas.length,
      ativas: nAtivas,
      paradas: g.contas.length - nAtivas,
      pct_ativas: div(nAtivas, g.contas.length),
      situacao: loja ? (nAtivas ? "Com live" : "Sem live") : undefined,
      ultima: loja ? c.ultima : undefined,
      dias_sem: loja && c.ultima ? dias(c.ultima, hoje) : undefined,
      lives: atual.lives,
      horas: atual.horas,
      gmv: atual.gmv,
      var_gmv: variacao(atual.gmv, anterior.gmv || null),
      parte: div(atual.gmv, total.atual.gmv),
      gmv_hora: valor("gmv_hora", atual),
      gmv_live: valor("gmv_live", atual),
      espectadores: atual.espectadores,
      var_espect: variacao(atual.espectadores, anterior.espectadores || null),
      conversao: valor("conversao", atual),
      pct_venda: valor("pct_com_venda", atual),
      pedidos: atual.pedidos,
      seguidores: atual.novos_seguidores,
    };
  });

  const rotuloNivel = { shopping: "Shopping", marca: "Marca", loja: "Loja" }[nivel];
  const colunas: Coluna[] = [
    { chave: "nome", rotulo: rotuloNivel, formato: "texto", fixa: true },
    ...(nivel === "loja"
      ? ([
          { chave: "situacao", rotulo: "Situação", formato: "texto", ajuda: "Se a conta fez live no período escolhido" },
          { chave: "ultima", rotulo: "Última live", formato: "data" },
          { chave: "dias_sem", rotulo: "Dias sem live", formato: "int", ajuda: "Dias desde a última live até hoje" },
        ] as Coluna[])
      : ([
          { chave: "carteira", rotulo: "Contas", formato: "int", ajuda: "Contas da carteira (todas que já fizeram live)" },
          { chave: "ativas", rotulo: "Com live", formato: "int", ajuda: "Contas que fizeram live no período" },
          { chave: "pct_ativas", rotulo: "% ativas", formato: "pct", ajuda: "Contas com live no período ÷ contas da carteira" },
        ] as Coluna[])),
    { chave: "gmv", rotulo: "GMV", formato: "brl", barra: true },
    { chave: "var_gmv", rotulo: "Var.", formato: "variacao", ajuda: "GMV contra o período anterior" },
    { chave: "parte", rotulo: "% do total", formato: "pct" },
    { chave: "lives", rotulo: "Lives", formato: "int" },
    { chave: "horas", rotulo: "Horas", formato: "horas" },
    { chave: "gmv_hora", rotulo: "GMV/hora", formato: "brl" },
    { chave: "gmv_live", rotulo: "GMV/live", formato: "brl" },
    { chave: "pedidos", rotulo: "Pedidos", formato: "int" },
    { chave: "espectadores", rotulo: "Espectadores", formato: "compacto" },
    { chave: "var_espect", rotulo: "Var. esp.", formato: "variacao", ajuda: "Espectadores contra o período anterior" },
    { chave: "conversao", rotulo: "Conversão", formato: "pct2", ajuda: "Compradores ÷ espectadores" },
    { chave: "pct_venda", rotulo: "Lives c/ venda", formato: "pct" },
    { chave: "seguidores", rotulo: "Seguidores", formato: "int", ajuda: "Novos seguidores" },
  ];

  // Painel da carteira: sempre sobre todas as contas do recorte (o filtro de situação não muda estes números).
  const nAtivas = carteira.filter(ativa).length;
  const carteiraAntes = contas.filter((c) => (!noEscopo || noEscopo.has(c.conta)) && (!c.primeira || c.primeira <= periodo.anteriorAte));
  const nAtivasAntes = carteiraAntes.filter(ativaAntes).length;
  const itemCarteira = (id: string, rotulo: string, v: number | null, ant: number | null, formato: ItemKpi["formato"], melhor: ItemKpi["melhor"], ajuda: string): ItemKpi =>
    ({ id, rotulo, valor: v, anterior: ant, formato, melhor, ajuda });
  const kpisCarteira = [
    itemCarteira("carteira", "Contas na carteira", carteira.length, carteiraAntes.length, "int", "maior", "Todas as contas do recorte que já fizeram live até o fim do período"),
    itemCarteira("ativas", "Com live no período", nAtivas, nAtivasAntes, "int", "maior", "Contas que fizeram ao menos uma live no período"),
    itemCarteira("paradas", "Sem live no período", carteira.length - nAtivas, carteiraAntes.length - nAtivasAntes, "int", "menor", "Contas da carteira que não fizeram live no período"),
    itemCarteira("pct_ativas", "% da carteira ativa", div(nAtivas, carteira.length), div(nAtivasAntes, carteiraAntes.length), "pct", "maior", "Contas com live ÷ contas na carteira"),
  ];

  const k = (id: string) => kpi(id, total.atual, total.anterior);
  const titulo = escolhido ? escolhido.grupo : "Carteira de contas";
  const rotuloSituacao = SITUACOES.find((s) => s.id === situacao)!.rotulo.toLowerCase();
  const recorte = situacao === "todas" ? "" : ` · contas ${rotuloSituacao}`;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <CabecalhoAnalise
        titulo={titulo}
        subtitulo={<>{escolhido ? `Desempenho das lojas do ${escolhido.segmento === "shopping" ? "shopping" : "grupo"}` : "Contas ativas e paradas e resultado de cada shopping e marca"} · <span className="num">{periodo.rotulo}</span></>}
        periodo={periodo}
        filtro={filtro}
        semValores={!escopo.valores}
      />

      <PainelKpis
        titulo="Carteira de contas"
        subtitulo="Quantas contas o recorte tem e quantas fizeram live no período"
        itens={kpisCarteira}
        acao={<FiltroSituacao valor={situacao} contagem={contagem} />}
      />
      <PainelKpis titulo={(escolhido ? "Resultado do shopping" : "Total do recorte") + recorte} itens={[k("gmv"), k("gmv_hora"), k("lives"), k("horas")]} />
      <PainelKpis titulo={"Audiência e conversão" + recorte} itens={[k("espectadores"), k("conversao"), k("pedidos"), k("pct_com_venda")]} />

      <Cartao
        titulo={(escolhido ? "Lojas" : nivel === "marca" ? "Comparativo de marcas" : "Comparativo de shoppings") + recorte}
        subtitulo={escolhido
          ? "Cada loja (conta) da carteira, com e sem live no período. Clique para ver as lives."
          : "Contas da carteira e desempenho no período. Clique num shopping para ver as lojas."}
      >
        <TabelaDados
          key={`${filtro.valor || "todos"}-${situacao}`} /* nova tabela ao trocar de nível: não herda a rolagem horizontal */
          linhas={tabela}
          ordemInicial={situacao === "paradas" && nivel === "loja"
            ? { chave: "dias_sem", desc: false }
            : { chave: escopo.valores ? "gmv" : "espectadores", desc: true }}
          busca={["nome"]}
          subtituloLinha="sub"
          linkPara={escolhido
            ? { base: "/lives?creator=", campo: "chave", extra: `&${qsPeriodo(periodo)}` }
            : { base: "/carteira?seg=", campo: "chave", extra: `&${qsPeriodo(periodo)}${situacao === "todas" ? "" : `&contas=${situacao}`}` }}
          linkRotulo={escolhido ? "Lives" : "Abrir"}
          colunas={colunas}
          vazio={situacao === "paradas" ? "Todas as contas do recorte fizeram live no período." : "Nenhuma conta neste recorte."}
        />
        {!escolhido && filtro.valor === "" && tabela.some((t) => t.chave === "conferir") && (
          <div className="mt-4">
            <Aviso>“Contas a conferir” ainda não têm shopping ou marca definidos no Cadastro de contas.</Aviso>
          </div>
        )}
      </Cartao>
    </div>
  );
}
