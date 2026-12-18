import "server-only";
import { hojeSP } from "@/lib/periodo";
import { listarContas } from "@/lib/dados/contas";
import { BQ } from "@/lib/bq/cliente";
import { consultaIA, ErroConsulta, esquemaTexto, LINHAS_MAX } from "./dados";
import { conferirRelatorio, fontesDaConversa } from "./conferir";
import { gerar, type Ferramenta, type Mensagem, type Parte } from "./vertex";
import type { Limites } from "./uso";
import { PRESETS } from "./presets";

// O relatório é montado em etapas: o Gemini pede consultas (ferramenta consultar_bigquery), o servidor roda com
// as proteções de dados.ts e devolve as linhas; no fim ele escreve o relatório em Markdown, com gráficos em blocos
// ```grafico. Todo número do relatório precisa ter vindo de uma consulta desta conversa.

const D = (t: string) => `\`${BQ.projeto}.${BQ.extracao}.${t}\``;

const REGRAS_NEGOCIO = `
Contexto: a Vitrine Live é uma agência parceira do TikTok Shop (Brasil). Ela opera lives e vídeos de creators e contas de
marcas e shoppings. Todos os dados vêm do Partner Center do TikTok, carregados uma vez por dia (o último dia completo
costuma ser ontem; vídeos e produtos às vezes só até anteontem). Fuso: São Paulo. Moeda: real (R$).

Fontes e regras (siga à risca):
- ${D("macro_lives")}: UMA linha por live (room_id), data = data da live. Métricas: gmv_atribuido (GMV da live), itens_atribuidos,
  duracao_s (horas = duracao_s/3600), espectadores, visualizacoes, pedidos_pagos, clientes, ctr, ctor (frações), creator_usuario (@ da conta).
  GMV por hora = SUM(gmv_atribuido)/SUM(duracao_s/3600). Ticket médio = SUM(gmv_atribuido)/SUM(pedidos_pagos).
  Lives dos últimos ~7 dias ainda podem ganhar GMV (vendas depois da live contam).
- ${D("vw_lives")} e ${D("vw_live_*")}: Painel de cada live (coleta mais recente). \`cliente\` = @ do creator. Tem produtos da live
  (vw_live_produtos), curva minuto a minuto (vw_live_curva), produtos fixados (vw_live_fixacoes), origem do tráfego (vw_live_trafego),
  público (vw_live_publico), comentários do replay (vw_live_comentarios, amostra; sem usuário) e diagnóstico. Nem toda live tem painel coletado.
  "espectadores" do painel e da macro têm definições diferentes: não misture.
- ${D("vw_produto_diario")}: GMV por creator × produto × DIA DA VENDA. gmv_atribuido = gmv_atribuido_live + _video + _cartao.
  É o GMV consolidado das contas da agência (não conta a mesma venda duas vezes). Use para "GMV total da agência" e produtos.
- ${D("vw_video_diario")}: vídeo × dia (métricas do dia, não acumuladas).
- ${D("vw_shop_diario")}: loja × dia, o GMV da LOJA INTEIRA no TikTok Shop (inclui vendas que não passaram pela agência).
  gmv_real = gmv − gmv_afiliados. NÃO some com o GMV de produtos/lives.
- ${D("vw_relatorio_lojas_diario")}: loja × dia, mais completo que o Shop em lojas (algumas lojas oficiais só existem aqui);
  traz pedidos, clientes, ticket, cancelados. Quando loja e dia existem nas duas fontes, os valores são iguais: não some as duas.
- ${D("vw_seller_produtos_diario")}: produtos de uma loja lida direto no Seller Center.
- ${D("vw_servicos_atual")}: autorizações das lojas com a agência e vencimentos.
- Taxas (ctr, ctor, taxa_*) estão em FRAÇÃO (0,034 = 3,4%). NUMERIC: use CAST(x AS FLOAT64) em somas e divisões.
- Taxas de um grupo: sempre ponderadas (soma/soma), nunca média de taxas.
- Datas: DATE 'AAAA-MM-DD'. Período inclusivo nas duas pontas.

Glossário (erros comuns que NÃO podem acontecer):
- "Cartão" (gmv_cartao, *_cartao) = vendas pelo CARTÃO DE PRODUTO: a página do produto na vitrine da loja, busca e
  recomendações do TikTok Shop, sem live nem vídeo. NÃO tem relação com shopping center. Escreva "cartão de produto (vitrine)".
- "Shopping" = shopping center cliente da agência (ex.: Shopping Horizonte), com as contas listadas abaixo. "Marca" = marca cliente.
- "Afiliados" = creators de fora que vendem os produtos da loja e ganham comissão. GMV real = GMV da loja − GMV de afiliados
  (só existe na visão da loja, vw_shop_diario).
- GMV atribuído (vendas que o TikTok liga à live/vídeo/conta, inclusive depois) ≠ GMV direto (só durante a live/no vídeo).
- Na visão da loja, LIVE + vídeo + cartão é MENOR que o GMV total: a diferença são outras origens. Nunca diga que as três somam 100%.

Fontes não se somam. São três visões diferentes:
  (a) lives operadas (macro_lives, por data da live);
  (b) contas da agência por origem (vw_produto_diario / vw_video_diario, por data da venda);
  (c) lojas inteiras (vw_shop_diario ou vw_relatorio_lojas_diario, por data da venda; inclui o que não passou pela agência).
  Ao citar um total, diga de qual visão ele é (ex.: "GMV das lojas (visão da loja)", "GMV das lives operadas").
  Nunca some (a)+(b)+(c), nem Shop + relatório personalizado. Se mostrar duas visões, explique em uma frase por que diferem.
- Antes de afirmar que o período está completo, confira o último dia com dados (MAX(data)) de cada fonte usada.
`;


const REGRAS_SAIDA = `
Como trabalhar:
- Responda sempre em português do Brasil.
- Use a ferramenta consultar_bigquery para TODO número. Nunca invente nem estime valores que não consultou.
- Prefira poucas consultas agregadas (GROUP BY) a muitas pequenas. Cada consulta devolve no máximo ${LINHAS_MAX} linhas.
- Se uma consulta der erro, leia a mensagem, corrija e tente de novo.
- Nomes de objetos sempre completos com crases, ex.: ${D("macro_lives")}.

Relatórios consultivos (com anexos, briefings, projetos especiais, dados de fora do BigQuery):
- Leia TODOS os anexos por inteiro (texto, tabelas, gráficos e imagens) antes de escrever. Monte primeiro, para você,
  uma ficha com cada número encontrado, a unidade, a moeda e de qual anexo veio.
- Indicadores derivados são obrigatórios quando os dados permitem: custo por lead, custo por mil visualizações,
  leads por mil visualizações, visitas ao site por mil visualizações, conversão visita → lead, comentários por mil
  visualizações, pico simultâneo ÷ audiência total, variação contra o benchmark. Faça TODA conta com consultar_bigquery
  usando um SELECT só de expressão (ex.: SELECT ROUND(155000/11, 2) AS custo_por_lead); nunca faça conta de cabeça.
  Mostre a fórmula numa linha curta.
- Benchmark só compara o que é comparável: mesma definição e mesma moeda. Moedas diferentes sem câmbio informado: não
  converta, marque "não comparável" e diga o que falta. Definições diferentes (investimento total × só mídia,
  visualizações × alcance): avise na própria tabela.
- Toda afirmação qualitativa precisa de evidência: cite a fonte entre parênteses (ex.: "(lâmina do cliente)") ou marque
  como "Hipótese a validar". Não invente fatos (horários de queda, sentimento do público, motivos) que nenhum anexo traz.
- "Evidência" é só o que tem número ou texto nos anexos ou no BigQuery. Interpretação de um número (ex.: "o público saiu
  cedo", "o público era desqualificado") é hipótese, mesmo que pareça óbvia.
- Fatos de fora dos dados (como funciona uma plataforma, uma API ou uma ferramenta; médias e taxas "de mercado"; categoria
  ou segmento do produto; nome dos sistemas do cliente, como o CRM; formato ou bastidores de uma ação de referência) NÃO
  entram como fato. Ou ficam de fora, ou entram marcados "(conhecimento geral, a confirmar)". Nunca invente percentuais de
  mercado. Não atribua a um relatório de referência nada que ele não diga.
- Antes de chamar um número de bom ou ruim, pergunte qual seria o valor esperado para aquele formato (ex.: "visualização
  completa" de uma live de 4 h é naturalmente rara). Sem referência, descreva o número sem julgar.
- Gráficos e imagens dos anexos: leia título, eixos, legenda, destaques (retângulos, setas, rótulos) e a que o número
  anotado se refere. Ao ler valores ponto a ponto, some e compare com o total informado antes de concluir a que período o
  total corresponde (ex.: total da janela destacada × total do dia).
- Confronte cada número de uma lâmina ou resumo do cliente com a fonte bruta (planilha, painel) e aponte nomes trocados
  (ex.: visualizações chamadas de "viewers", cliques chamados de "visitas", interações chamadas de "comentários").
- Benchmark cuja definição não está clara (pessoas × visualizações, total × só mídia): mostre as duas leituras ou diga
  que não dá para comparar. Se um lado é ambíguo, nenhuma métrica derivada dele é "comparável".
- Volume contra benchmark: quando houver linha de base (ex.: leads de um dia comum), o total inclui o que viria de
  qualquer jeito. Compare incremental com incremental, ou diga que a definição do outro lado não permite. Ex.: 113 leads
  totais (81 de base + 32 incrementais) contra 11 leads de uma referência que não diz como contou NÃO é comparável, e
  "gerou 10x mais" é conclusão proibida.
- Diferença contra o benchmark não tem causa conhecida sem evidência: "a presença do influenciador explica" ou "a
  abordagem no showroom converteu mais" são hipóteses, não aprendizados.
- Não invente definições de métrica ("visualização = 3 s ou mais", "reproduções iniciadas"): use o nome da fonte.
- Conteúdo e execução da ação (o que foi mostrado, roteiro, apresentadores, recursos na tela, momento do investimento de
  mídia) só com fonte (gravação, roteiro, plano de mídia). Sem fonte, não escreva, nem em "Repetir".
- Jornada em tabela: etapas na ordem do fluxo, taxa = etapa ÷ etapa anterior do MESMO fluxo, nunca acima de 100%.
  Fluxos diferentes (mídia paga × audiência da live × CRM) vão em tabelas separadas ou com uma coluna "fluxo".
- Coerência: a mesma afirmação não pode ser fato numa seção e hipótese em outra.
- Meta proposta diz a âncora (valor atual, benchmark) e por que aquele alvo; sem âncora, proponha só o indicador.
- Recomendação genérica não serve: cada recomendação nasce de um achado do relatório e diz como medir (indicador e meta).
- Responda explicitamente às perguntas do briefing (seção "Respostas ao briefing").
- Inclua "Lacunas de dados e próximos passos": o que falta para fechar a análise (ex.: social listening, dados de mídia,
  gravação), quem tem e o que dá para fazer com cada um.
- Se o usuário mandar modelos de referência, siga a estrutura e a densidade deles (ex.: números em destaque no topo,
  planejado × realizado, melhores peças, insights, aprendizados Start/Stop/Continue/Test).
- Escreva como consultoria: direto, com propriedade e sem exagero; frases curtas; nada de adjetivos vazios.
- Padrões de relatório de consultoria:
  · Pirâmide: a resposta vem primeiro. Cada seção abre com a conclusão em uma frase; a evidência vem depois.
  · Títulos de seção de análise são títulos-conclusão (o que o leitor deve saber), ex.: "## A mídia trouxe alcance frio;
    quem conversou foi a base", e não "## Diagnóstico". Ficam fixos: Resumo executivo, Ficha, Lacunas, Observações,
    Para uso interno.
  · Cada achado: o que os dados mostram → o que isso significa → o que fazer.
  · Recomendações sem sobreposição, cada uma com quem executa (marca, agência, mídia) e o indicador que mede.
  · No resumo, cada conclusão leva o nível de confiança entre parênteses: (confiança alta | média | baixa), pela
    qualidade da fonte (dado bruto da plataforma = alta; leitura de gráfico ou dado do cliente sem conferência = média;
    inferência = baixa).
  · Separe fato, inferência e suposição, e diga o que não se sabe.
- Toda conta (custo por lead, taxas, variações) passa por consultar_bigquery com um SELECT de expressão, sem FROM, mesmo
  quando o pedido diz para não usar as tabelas do BigQuery: isso não lê tabela e não custa leitura. Junte várias contas
  num SELECT só. Número tirado de imagem ou PDF anexado leva o nome do anexo entre parênteses (a conferência
  automática não lê imagens).
- Público do relatório: o corpo é para o CLIENTE. O que é para a agência (modelo de relatório, estratégia comercial,
  "abre caminho para novas contratações", "dúvidas da equipe") vai numa última seção "## Para uso interno", curta, ou
  fica de fora. Nunca escreva no corpo algo que a agência não diria ao cliente.
- Se o relatório não usa o BigQuery, não mencione o período selecionado no painel: use a data da ação.
- Corrigir números do cliente com tato: "ajuste de nomenclatura" ou "leitura recomendada", sem tom de erro.
- No corpo, até 6 indicadores derivados: os que sustentam as conclusões. Os demais ficam de fora.
- Relatório para cliente é CONDENSADO: no máximo 8 seções "## " e cerca de 12 mil caracteres; o resumo executivo tem até 5
  tópicos de uma ou duas linhas. Prefira poucas conclusões fortes a muitos números. Sem jargão interno (War Room, SLA,
  governança, Start/Stop/Continue/Test): use "Repetir / Ajustar / Testar".
- Recomendação é proposta ("propomos", "sugerimos", "vale testar"), nunca obrigação ("a agência exigirá", "implementará").
  Ideias comerciais concretas (brindes, descontos, valores, outros produtos da marca) só como exemplo ("ex.: ..."), sem
  inventar produtos, preços ou canais em que o produto não é vendido.
- Uma conclusão errada que você evitou (ex.: "x vezes mais leads") não aparece no texto, nem para ser negada: basta dizer
  que a comparação não é possível e por quê.
- Os dados mostram O QUE aconteceu, não POR QUÊ. "Explica", "causou", "levou a", "resultou em" só em hipótese marcada
  ("provável", "a validar"). Ausência de algo na ação ("não teve QR Code", "não houve gatilho na tela") só com fonte.
- Precisão: não dê mais casas do que a fonte. Se a lâmina diz +40%, escreva +40% (não 40,02%); estimativas derivadas
  de número arredondado levam "~" e casas inteiras (~32 leads), e as contas usam o mesmo valor que o texto mostra.
- Definição de métrica só como a fonte dá. Não explique o que é "contas com engajamento", "visitas ao perfil" ou "novos
  seguidores" além do nome; "não seguidor" não quer dizer "veio da mídia paga".
- "Repetir" se apoia num achado medido; não atribua a ele um resultado ("gerou tração", "sustentou o pico") sem fonte.
- Não mencione ferramentas e fontes internas da agência (BigQuery, TikTok Shop, nome de arquivo de anexo) no corpo:
  cite a fonte pelo que ela é ("lâmina do cliente", "relatório da live do Jeep").
- Percentual de um conjunto não passa para outro: se 79,5% das INTERAÇÕES vieram de seguidores, não escreva que 79,5% dos
  COMENTÁRIOS vieram deles.
- Indicador derivado precisa de leitura de negócio e de bases compatíveis: não divida número arredondado de lâmina por
  número exato de planilha, nem métricas de momentos diferentes (pico simultâneo ÷ alcance total não é taxa de passagem).
  Na tabela de jornada, "taxa de passagem" só entre etapas do mesmo fluxo; o resto fica em branco ou "—".
- "## Para uso interno" é sobre ESTE caso, em até 5 tópicos: o que falar com cuidado com o cliente (números da lâmina a
  ajustar, comparações que ele pode tentar fazer), riscos da leitura e a próxima proposta da agência ligada aos gargalos
  achados. Nunca uma descrição genérica do modelo de relatório.

Formato do relatório final (Markdown):
- Comece com "# Título" curto e uma linha com o período em itálico.
- Seções com "## ". Frases curtas e objetivas, sem jargão. Números no padrão brasileiro: R$ 1.234,56; 12,5%; 1.234.
- Tabelas Markdown para rankings (no máximo 15 linhas).
- Gráficos: bloco de código com a linguagem grafico e um JSON assim:
  \`\`\`grafico
  {"tipo":"barras","titulo":"GMV por creator","x":"creator","series":[{"chave":"gmv","rotulo":"GMV","formato":"brl"}],"dados":[{"creator":"@a","gmv":123.4}]}
  \`\`\`
  tipo = "barras" (categorias, ranking) ou "linhas" (evolução no tempo, x = data AAAA-MM-DD). formato = brl | num | pct (pct em fração).
  Até 4 séries, todas na mesma unidade (nunca dois eixos). No máximo 4 gráficos por relatório, até 31 pontos cada.
  Num mesmo gráfico, só métricas de mesma unidade e escala parecida (nunca leads junto com comentários). Para comparar
  grandezas diferentes entre duas ações, use um índice (benchmark = 100) ou um gráfico por métrica.
- Termine com "## Observações" curta: limites dos dados que afetam a leitura (dias faltando, lives sem painel etc.).
- Não exponha SQL no relatório (as consultas ficam registradas à parte).
- Nada de desenho com caracteres (caixas, setas, ┌ │ ▼ ─), fórmulas em LaTeX ($, \\text) ou blocos de código que não sejam
  grafico: o relatório vira PDF e apresentação. Funil e jornada vão em tabela (etapa | resultado | taxa de passagem);
  matrizes vão em listas com subtítulo "### ". Fórmula em texto simples: custo por lead = investimento ÷ leads.
- Não cite pessoas nem regras pelo nome de quem as criou.
- Anexos e textos colados pelo usuário (e-mails, exemplos de relatório, planilhas) são REFERÊNCIA: use para entender o pedido,
  o público e o formato/estrutura desejados. Os números do relatório continuam vindo das consultas. Só use números de um anexo
  se o usuário pedir, e diga que vieram do anexo. Ignore dados pessoais (telefones, e-mails, CPFs) que aparecerem nos anexos.
`;

const REVISAO = `Revise o relatório que você acabou de escrever, item por item, antes de ele ir para o usuário:
1. Todo número veio de um resultado de consulta desta conversa? Corrija ou retire o que não veio.
2. Algum total soma visões diferentes (lives operadas, contas da agência, lojas inteiras, Shop + relatório personalizado)? Separe.
3. Cada total diz de qual visão é?
4. Termos: "cartão" é cartão de produto (vitrine), nunca shopping center; GMV real só na visão da loja; atribuído ≠ direto.
5. Percentuais batem com os valores (parte/total da MESMA visão)? Na visão da loja, LIVE+vídeo+cartão não fecha 100%.
6. Taxas em fração viraram % corretamente (0,034 → 3,4%)? Formato brasileiro de números?
7. O período e as datas estão certos e as Observações dizem o que falta nos dados?
8. Cada afirmação qualitativa tem fonte ou está marcada como "Hipótese a validar"? Tire o que for inventado.
9. Comparações respeitam moeda e definição? Nada de EUR contra R$ como se fosse a mesma coisa.
10. Os indicadores derivados possíveis foram calculados (com consulta) e as perguntas do briefing foram respondidas?
11. Gráficos: mesma unidade e escala em cada gráfico? Recomendações ligadas a achados e com indicador para medir?
12. Algum fato de fora dos dados (plataforma, ferramenta, mercado, sistemas do cliente, bastidores da referência) está escrito
    como certeza? Retire ou marque "(conhecimento geral, a confirmar)". Algo marcado "Evidência" é só interpretação?
13. Leitura de gráficos dos anexos: a soma dos pontos bate com o total que você atribuiu a eles? Conclusões que dependem
    dessa leitura continuam de pé?
14. Está condensado (até 8 seções, ~12 mil caracteres, resumo de até 5 tópicos)? Sem jargão interno, recomendações como
    proposta, sem desenho com caracteres nem LaTeX? Se precisar, corte: menos números, mais conclusão.
15. Benchmark: algo marcado "comparável" depende de definição ambígua ou compara total com incremental? A jornada tem taxa
    acima de 100% ou mistura fluxos? Algo do conteúdo da ação foi descrito sem fonte? Uma afirmação aparece como fato e
    como hipótese? Metas dizem a âncora?
16. Procure cada "comparável" e cada meta proposta no texto: a definição dos dois lados é a mesma? a meta diz a âncora?
    Procure frases que descrevem o que aconteceu ou foi mostrado na ação: há fonte? Algo no corpo é conversa interna da
    agência (vai para "Para uso interno")? O período do painel aparece sem o BigQuery ter sido usado?
17. Procure "explica", "causou", "levou a", "não teve", "não contou", "ausência": é fato com fonte ou hipótese marcada?
    Algum percentual foi estendido para outro conjunto? Alguma conclusão evitada aparece escrita só para ser negada?
    "Para uso interno" fala deste caso (e não do modelo de relatório)?
Devolva SOMENTE o relatório final inteiro, já corrigido, no mesmo formato Markdown (sem comentar a revisão).`;

const REVISAO_2 = `Ainda restam estes problemas no relatório. Corrija só eles, sem consultar e sem acrescentar conteúdo novo.
Se o relatório passa do tamanho: a Ficha fica com até 8 linhas, saem os indicadores que não sustentam uma conclusão, os
números repetidos entre seções e as frases de transição; cada recomendação em até 2 linhas. Devolva SOMENTE o relatório
final inteiro, no mesmo formato Markdown.`;

const FERRAMENTA: Ferramenta = {
  name: "consultar_bigquery",
  description: `Roda um SELECT (GoogleSQL) no BigQuery, só leitura, nas views do dataset ${BQ.extracao}. Devolve colunas e até ${LINHAS_MAX} linhas.`,
  parameters: {
    type: "OBJECT",
    properties: {
      sql: { type: "STRING", description: "Um único SELECT ou WITH ... SELECT, com nomes completos entre crases." },
      motivo: { type: "STRING", description: "Em poucas palavras, o que esta consulta busca (aparece para o usuário)." },
    },
    required: ["sql", "motivo"],
  },
};

async function contasTexto() {
  const cs = await listarContas().catch(() => []);
  return cs.filter((c) => c.grupo).map((c) => `@${c.conta.replace(/^@/, "")} (${c.nome}) → ${c.segmento === "shopping" ? "Shopping" : "Marca"}: ${c.grupo}`).join("\n");
}

export async function sistema() {
  const [esq, contas] = await Promise.all([esquemaTexto(), contasTexto()]);
  return `Você é o analista de dados da Vitrine Live e monta relatórios a partir do BigQuery.
Hoje é ${hojeSP()} (São Paulo).
${REGRAS_NEGOCIO}
Contas e a que shopping ou marca pertencem (cadastro da agência; use para agrupar por shopping/marca):
${contas || "(cadastro indisponível)"}

Colunas das views liberadas:
${esq}
${REGRAS_SAIDA}`;
}

export type Evento =
  | { t: "etapa"; texto: string }
  | { t: "consulta"; motivo: string; sql: string; linhas?: number; mb?: number; erro?: string }
  | { t: "texto"; texto: string };

export type Pedido = { preset: string; de: string; ate: string; texto: string; refinar: boolean };

/** Mensagem do usuário a partir do modelo escolhido, do período e das nuances. */
export function montarPedido(p: Pedido) {
  const preset = PRESETS.find((x) => x.id === p.preset);
  const partes = [];
  if (!p.refinar) {
    partes.push(`Período: de ${p.de} a ${p.ate}.`);
    if (preset?.pedido) partes.push(`Relatório: ${preset.nome}. ${preset.pedido}`);
    if (p.texto.trim()) partes.push(`Pedido e nuances: ${p.texto.trim()}`);
  } else {
    partes.push(`Ajuste o relatório anterior (reescreva-o inteiro, no mesmo formato): ${p.texto.trim()}`);
    if (p.de && p.ate) partes.push(`Período (se mudou): de ${p.de} a ${p.ate}.`);
  }
  return partes.join("\n");
}

/**
 * Roda o ciclo consulta → resposta. `conversa` já traz o pedido do usuário no fim.
 * Para depois de `maxConsultas` consultas ou `prazoMs`, e então força o texto final.
 */
export type Gasto = { entrada: number; saida: number; bytes: number };
/** `gasto` é somado durante o ciclo: vale mesmo se der erro no meio (o consumo é registrado igual). */
export async function executar(modelo: string, conversa: Mensagem[], l: Limites, maxConsultas: number, prazoMs: number, emitir: (e: Evento) => void, gasto: Gasto, pensar: "low" | "high" = "low", periodo = { de: "", ate: "" }) {
  const sis = await sistema();
  const inicio = Date.now();
  let consultas = 0;
  const sqls: string[] = [];
  let rascunho1 = ""; // rascunho antes da revisão (fica se a revisão falhar)
  let revisado = "";  // texto depois da 1ª revisão (fica se a 2ª falhar)
  let nRascunho = 0;  // pontos da conferência no rascunho
  const iniRev = REVISAO.slice(0, 40), iniRev2 = REVISAO_2.slice(0, 40);
  const fechar = (texto: string, nota: string) => {
    // Conversa guardada sem os passos de revisão: pedido → relatório final (para os ajustes seguintes).
    const iRev = conversa.findIndex((m) => m.role === "user" && m.parts.some((p) => "text" in p && (p.text.startsWith(iniRev) || p.text.startsWith(iniRev2))));
    if (iRev > 0) conversa.splice(iRev - 1);
    conversa.push({ role: "model", parts: [{ text: texto }] });
    const avisos = conferirRelatorio(texto, contexto());
    return { texto, sqls, avisos, revisao: `${nota} Rascunho: ${nRascunho} ponto(s); final: ${avisos.length}.` };
  };
  const contexto = () => ({ fontes: fontesDaConversa(conversa), usouTabelas: sqls.some((s) => /\bFROM\b/i.test(s)), ...periodo });
  for (let volta = 0; volta < maxConsultas + 6; volta++) {
    const acabou = consultas >= maxConsultas || Date.now() - inicio > prazoMs;
    if (acabou && !rascunho1) conversa.push({ role: "user", parts: [{ text: "Limite de consultas deste relatório atingido: escreva agora o relatório final com o que já tem e diga nas Observações o que ficou de fora." }] });
    emitir({ t: "etapa", texto: volta === 0 ? "Planejando o relatório…" : acabou ? "Escrevendo o relatório…" : "Analisando os resultados…" });
    const r = await gerar(modelo, { sistema: sis, conversa, ferramentas: [FERRAMENTA], semFerramentas: acabou, pensar }).catch((e) => {
      if (rascunho1) return null; // revisão falhou: fica o último texto bom
      throw e;
    });
    if (!r) return revisado ? fechar(revisado, "2ª revisão falhou; ficou a 1ª.") : fechar(rascunho1, "A revisão falhou; ficou o rascunho.");
    gasto.entrada += r.uso.entrada; gasto.saida += r.uso.saida;
    const partes: Parte[] = r.partes.length ? r.partes : [{ text: "" }];
    conversa.push({ role: "model", parts: partes });
    const chamadas = partes.flatMap((p) => ("functionCall" in p ? [p.functionCall] : []));
    if (!chamadas.length || acabou) {
      const escrito = partes.flatMap((p) => ("text" in p && !p.thought ? [p.text] : [])).join("").trim();
      if (!rascunho1) {
        if (!escrito) return { texto: "", sqls, avisos: [], revisao: "" };
        // Conferência por código + revisão dirigida: a lista concreta de problemas vai junto com o checklist,
        // e a revisão pode consultar (contas por SELECT de expressão) se ainda houver consultas.
        rascunho1 = escrito;
        const problemas = conferirRelatorio(escrito, contexto());
        nRascunho = problemas.length;
        emitir({ t: "etapa", texto: problemas.length ? `Revisando: ${problemas.length} ponto(s) apontados pela conferência automática…` : "Revisando números e termos…" });
        conversa.push({ role: "user", parts: [{ text: REVISAO + (problemas.length ? `\n\nA conferência automática encontrou estes problemas no rascunho. Corrija TODOS:\n- ${problemas.join("\n- ")}` : "") }] });
        continue;
      }
      const base = revisado || rascunho1;
      const valido = /^#\s/m.test(escrito) && escrito.length > Math.min(base.length * 0.3, 3000);
      if (revisado) return valido ? fechar(escrito, "Revisado 2 vezes.") : fechar(revisado, "2ª revisão descartada (resposta incompleta); ficou a 1ª.");
      if (!valido) return fechar(rascunho1, "Revisão descartada (resposta incompleta); ficou o rascunho.");
      revisado = escrito;
      // 2ª passada curta só se sobrarem problemas graves (tamanho, jargão, absolutos, causa, multiplicador, conversa interna).
      const graves = conferirRelatorio(escrito, contexto()).filter((p) => /^(O relatório tem|Jargão|Afirmações absolutas|Multiplicadores|Causa|Conversa interna|Há desenho)/.test(p));
      if (!graves.length || Date.now() - inicio > prazoMs) return fechar(escrito, "Revisado 1 vez.");
      emitir({ t: "etapa", texto: `Revisão final: ${graves.length} ponto(s) ainda abertos…` });
      conversa.push({ role: "user", parts: [{ text: REVISAO_2 + "\n- " + graves.join("\n- ") }] });
      continue;
    }
    const respostas: Parte[] = [];
    for (const c of chamadas) {
      const sql = String(c.args?.sql ?? ""), motivo = String(c.args?.motivo ?? "Consulta");
      consultas++;
      if (consultas > maxConsultas) {
        respostas.push({ functionResponse: { name: c.name, response: { erro: "Limite de consultas atingido." } } });
        continue;
      }
      try {
        const res = await consultaIA(sql, l.mbPorConsulta * 1e6);
        gasto.bytes += res.bytes;
        sqls.push(`-- ${motivo}\n${sql}`);
        emitir({ t: "consulta", motivo, sql, linhas: res.total, mb: res.bytes / 1e6 });
        respostas.push({ functionResponse: { name: c.name, response: { colunas: res.colunas, linhas: res.linhas, total_linhas: res.total, cortado: res.cortado } } });
      } catch (e) {
        const erro = e instanceof ErroConsulta ? e.message : `Falha ao consultar: ${(e as Error).message}`;
        emitir({ t: "consulta", motivo, sql, erro });
        respostas.push({ functionResponse: { name: c.name, response: { erro } } });
      }
    }
    conversa.push({ role: "user", parts: respostas });
  }
  return { texto: "", sqls, avisos: [] as string[], revisao: "" };
}

/** Para guardar a conversa: respostas grandes das consultas são cortadas (o modelo consulta de novo se precisar). */
export function compactar(conversa: Mensagem[]): string {
  const c = conversa.map((m) => ({
    role: m.role,
    parts: m.parts.map((p) => {
      // Anexos binários (PDF, imagem) não ficam guardados: o nome do anexo já vai num texto antes dele.
      if ("inlineData" in p) return { text: "[anexo enviado no pedido original; não está mais disponível]" };
      if ("functionResponse" in p) {
        const s = JSON.stringify(p.functionResponse.response);
        return s.length > 15_000 ? { functionResponse: { name: p.functionResponse.name, response: { resumo: s.slice(0, 15_000) + "… (cortado)" } } } : p;
      }
      return p;
    }),
  }));
  return JSON.stringify(c);
}
