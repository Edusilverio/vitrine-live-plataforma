// Catálogo de KPIs de live commerce: fonte única de definição.
// As métricas com `calcular` são computadas a partir do agregado da macro_lives
// (somas no período; taxas sempre ponderadas, nunca média de taxas).

import { div, type Formato } from "./formato";

/** Somas de um conjunto de lives (um período, um creator, um dia...). */
export type Agregado = {
  lives: number;
  creators: number;
  lives_com_venda: number;
  gmv: number;
  gmv_direto: number;
  itens: number;
  pedidos: number;
  clientes: number;
  espectadores: number;
  visualizacoes: number;
  horas: number;
  curtidas: number;
  comentarios: number;
  compartilhamentos: number;
  novos_seguidores: number;
  impressoes_produto: number;
  cliques_produto: number;
  /** Σ(duração média de visualização × visualizações), para média ponderada. */
  seg_assistidos: number;
};

export type Status = "ativo" | "disponivel" | "novo_dado";
export type Grupo =
  | "Receita"
  | "Operação"
  | "Audiência"
  | "Engajamento"
  | "Conversão"
  | "Lojas"
  | "Mídia e ROI"
  | "Produto"
  | "Cliente e recorrência"
  | "Gestão";

export type Metrica = {
  id: string;
  nome: string;
  grupo: Grupo;
  definicao: string;
  formula: string;
  fonte: string;
  status: Status;
  formato: Formato;
  /** Direção boa (para colorir a variação). */
  melhor: "maior" | "menor" | "neutro";
  calcular?: (a: Agregado) => number | null;
  /** Observação de uso / por que importa. */
  nota?: string;
};

const MACRO = "macro_lives (Partner Center › Análise de LIVE)";
const PAINEL = "Painel da LIVE (vw_lives e vw_live_*)";
const SHOP = "Análise da loja (vw_shop_diario / shop_lojas)";

export const METRICAS: Metrica[] = [
  // ───────── Receita
  { id: "gmv", nome: "GMV atribuído", grupo: "Receita", status: "ativo", formato: "brl", melhor: "maior",
    definicao: "Valor bruto dos pedidos atribuídos às lives, inclusive compras feitas depois da live a partir do link.",
    formula: "Σ gmv_atribuido", fonte: MACRO, calcular: (a) => a.gmv,
    nota: "Amadurece: lives dos últimos ~7 dias ainda sobem." },
  { id: "gmv_direto", nome: "GMV direto", grupo: "Receita", status: "ativo", formato: "brl", melhor: "maior",
    definicao: "Pedidos pagos feitos durante a live pelas contas oficial e de marketing do vendedor.",
    formula: "Σ gmv_direto", fonte: MACRO, calcular: (a) => a.gmv_direto },
  { id: "gmv_hora", nome: "GMV por hora ao vivo", grupo: "Receita", status: "ativo", formato: "brl", melhor: "maior",
    definicao: "Produtividade da transmissão: quanto cada hora no ar gera.",
    formula: "GMV atribuído ÷ horas ao vivo", fonte: MACRO, calcular: (a) => div(a.gmv, a.horas),
    nota: "Principal KPI de eficiência para comparar creators e horários." },
  { id: "gmv_live", nome: "GMV médio por live", grupo: "Receita", status: "ativo", formato: "brl", melhor: "maior",
    definicao: "Resultado médio de cada transmissão.", formula: "GMV atribuído ÷ lives", fonte: MACRO,
    calcular: (a) => div(a.gmv, a.lives) },
  { id: "ticket_item", nome: "Preço médio por item", grupo: "Receita", status: "ativo", formato: "brl2", melhor: "neutro",
    definicao: "Valor médio de cada unidade vendida (mesma conta do 'ticket' do Painel da LIVE).",
    formula: "GMV atribuído ÷ itens atribuídos", fonte: MACRO, calcular: (a) => div(a.gmv, a.itens) },
  { id: "gmv_cliente", nome: "GMV por comprador", grupo: "Receita", status: "ativo", formato: "brl2", melhor: "maior",
    definicao: "Gasto médio de cada cliente que comprou direto na live (AOV por comprador).",
    formula: "GMV direto ÷ clientes", fonte: MACRO, calcular: (a) => div(a.gmv_direto, a.clientes) },
  { id: "gpm", nome: "GMV por mil visualizações", grupo: "Receita", status: "ativo", formato: "brl2", melhor: "maior",
    definicao: "Monetização da audiência: quanto cada mil visualizações rende.",
    formula: "GMV atribuído ÷ visualizações × 1.000", fonte: MACRO,
    calcular: (a) => { const v = div(a.gmv, a.visualizacoes); return v == null ? null : v * 1000; },
    nota: "O TikTok publica o 'GPM de exibição' por mil impressões; a macro não traz impressões da live, por isso usamos visualizações." },

  // ───────── Operação
  { id: "lives", nome: "Lives realizadas", grupo: "Operação", status: "ativo", formato: "int", melhor: "maior",
    definicao: "Transmissões no período, de todos os creators.", formula: "contagem de room_id", fonte: MACRO,
    calcular: (a) => a.lives },
  { id: "horas", nome: "Horas ao vivo", grupo: "Operação", status: "ativo", formato: "horas", melhor: "maior",
    definicao: "Tempo total no ar.", formula: "Σ duracao_s ÷ 3.600", fonte: MACRO, calcular: (a) => a.horas },
  { id: "duracao_live", nome: "Duração média da live", grupo: "Operação", status: "ativo", formato: "horas", melhor: "neutro",
    definicao: "Tempo médio de cada transmissão.", formula: "horas ao vivo ÷ lives", fonte: MACRO,
    calcular: (a) => div(a.horas, a.lives) },
  { id: "creators", nome: "Creators ativos", grupo: "Operação", status: "ativo", formato: "int", melhor: "maior",
    definicao: "Contas (lojas/creators) com pelo menos uma live no período.", formula: "contagem distinta de creator_usuario",
    fonte: MACRO, calcular: (a) => a.creators },
  { id: "pct_com_venda", nome: "Lives com venda", grupo: "Operação", status: "ativo", formato: "pct", melhor: "maior",
    definicao: "Parcela das lives que gerou ao menos R$ 1 de GMV atribuído.",
    formula: "lives com GMV > 0 ÷ lives", fonte: MACRO, calcular: (a) => div(a.lives_com_venda, a.lives),
    nota: "Indicador de qualidade operacional: lives sem venda consomem estúdio e equipe sem retorno." },

  // ───────── Audiência
  { id: "espectadores", nome: "Espectadores", grupo: "Audiência", status: "ativo", formato: "int", melhor: "maior",
    definicao: "Pessoas que assistiram às lives (soma por live; a mesma pessoa em duas lives conta duas vezes).",
    formula: "Σ espectadores", fonte: MACRO, calcular: (a) => a.espectadores,
    nota: "Difere um pouco do Painel da LIVE por definição; não misturar as fontes." },
  { id: "visualizacoes", nome: "Visualizações", grupo: "Audiência", status: "ativo", formato: "int", melhor: "maior",
    definicao: "Entradas na live (uma pessoa pode entrar várias vezes).", formula: "Σ visualizacoes", fonte: MACRO,
    calcular: (a) => a.visualizacoes },
  { id: "tempo_medio", nome: "Tempo médio de visualização", grupo: "Audiência", status: "ativo", formato: "seg", melhor: "maior",
    definicao: "Quanto tempo, em média, cada visualização durou (retenção).",
    formula: "Σ(duração média × visualizações) ÷ Σ visualizações", fonte: MACRO,
    calcular: (a) => div(a.seg_assistidos, a.visualizacoes) },
  { id: "novos_seguidores", nome: "Novos seguidores", grupo: "Audiência", status: "ativo", formato: "int", melhor: "maior",
    definicao: "Seguidores ganhos pelos creators durante as lives.", formula: "Σ novos_seguidores", fonte: MACRO,
    calcular: (a) => a.novos_seguidores },
  { id: "seguidores_mil", nome: "Seguidores por mil visualizações", grupo: "Audiência", status: "ativo", formato: "dec1", melhor: "maior",
    definicao: "Capacidade da live de construir base própria.", formula: "novos seguidores ÷ visualizações × 1.000",
    fonte: MACRO, calcular: (a) => { const v = div(a.novos_seguidores, a.visualizacoes); return v == null ? null : v * 1000; } },

  // ───────── Engajamento
  { id: "taxa_comentarios", nome: "Comentários por visualização", grupo: "Engajamento", status: "ativo", formato: "pct", melhor: "maior",
    definicao: "Intensidade da conversa no chat.", formula: "comentários ÷ visualizações", fonte: MACRO,
    calcular: (a) => div(a.comentarios, a.visualizacoes) },
  { id: "taxa_compart", nome: "Compartilhamentos por visualização", grupo: "Engajamento", status: "ativo", formato: "pct2", melhor: "maior",
    definicao: "Alcance orgânico gerado pela própria audiência.", formula: "compartilhamentos ÷ visualizações", fonte: MACRO,
    calcular: (a) => div(a.compartilhamentos, a.visualizacoes) },
  { id: "curtidas_vis", nome: "Curtidas por visualização", grupo: "Engajamento", status: "ativo", formato: "dec1", melhor: "maior",
    definicao: "Curtidas (toques na tela) por entrada; uma pessoa curte muitas vezes.", formula: "curtidas ÷ visualizações",
    fonte: MACRO, calcular: (a) => div(a.curtidas, a.visualizacoes) },

  // ───────── Conversão
  { id: "ctr", nome: "CTR de produto", grupo: "Conversão", status: "ativo", formato: "pct", melhor: "maior",
    definicao: "Parcela das visualizações que virou clique em um produto (definição do TikTok).",
    formula: "cliques no produto ÷ visualizações", fonte: MACRO, calcular: (a) => div(a.cliques_produto, a.visualizacoes) },
  { id: "ctor", nome: "CTOR (clique → pedido)", grupo: "Conversão", status: "ativo", formato: "pct", melhor: "maior",
    definicao: "Parcela dos cliques em produto que virou pedido pago.", formula: "pedidos pagos ÷ cliques no produto",
    fonte: MACRO, calcular: (a) => div(a.pedidos, a.cliques_produto) },
  { id: "ctr_impressao", nome: "CTR por impressão de produto", grupo: "Conversão", status: "ativo", formato: "pct", melhor: "maior",
    definicao: "Parcela das vezes que o card do produto apareceu e foi clicado.",
    formula: "cliques no produto ÷ impressões do produto", fonte: MACRO,
    calcular: (a) => div(a.cliques_produto, a.impressoes_produto) },
  { id: "conversao", nome: "Conversão de espectador", grupo: "Conversão", status: "ativo", formato: "pct2", melhor: "maior",
    definicao: "Parcela dos espectadores que comprou durante a live.", formula: "clientes ÷ espectadores", fonte: MACRO,
    calcular: (a) => div(a.clientes, a.espectadores),
    nota: "KPI-síntese do funil; referência de mercado para live commerce costuma ficar entre 1% e 5%." },
  { id: "pedidos", nome: "Pedidos pagos", grupo: "Conversão", status: "ativo", formato: "int", melhor: "maior",
    definicao: "Pedidos de SKU pagos feitos direto da live.", formula: "Σ pedidos_pagos", fonte: MACRO,
    calcular: (a) => a.pedidos },
  { id: "itens", nome: "Itens vendidos", grupo: "Conversão", status: "ativo", formato: "int", melhor: "maior",
    definicao: "Unidades atribuídas às lives.", formula: "Σ itens_atribuidos", fonte: MACRO, calcular: (a) => a.itens },
  { id: "clientes", nome: "Compradores", grupo: "Conversão", status: "ativo", formato: "int", melhor: "maior",
    definicao: "Clientes que compraram direto da live (soma por live).", formula: "Σ clientes", fonte: MACRO,
    calcular: (a) => a.clientes },

  // ───────── Lojas (Análise da loja)
  { id: "gmv_loja", nome: "GMV da loja", grupo: "Lojas", status: "ativo", formato: "brl", melhor: "maior",
    definicao: "Todo o GMV da loja no TikTok Shop, de qualquer origem (live, vídeo, vitrine, afiliados...).",
    formula: "Σ gmv", fonte: SHOP },
  { id: "gmv_real", nome: "GMV Real", grupo: "Lojas", status: "ativo", formato: "brl", melhor: "maior",
    definicao: "GMV sem a parte vendida por afiliados.", formula: "GMV − GMV de afiliados", fonte: SHOP },
  { id: "share_live", nome: "Participação da live no GMV", grupo: "Lojas", status: "ativo", formato: "pct", melhor: "maior",
    definicao: "Quanto do faturamento da loja veio de lives: mostra o peso do nosso trabalho no resultado da marca.",
    formula: "GMV LIVE ÷ GMV da loja", fonte: SHOP },
  { id: "taxa_reembolso", nome: "Taxa de reembolso", grupo: "Lojas", status: "ativo", formato: "pct", melhor: "menor",
    definicao: "Valor reembolsado sobre o GMV.", formula: "reembolsos ÷ GMV", fonte: SHOP },
  { id: "conversao_loja", nome: "Conversão da loja", grupo: "Lojas", status: "ativo", formato: "pct2", melhor: "maior",
    definicao: "Taxa de conversão de visitantes da loja informada pelo TikTok.", formula: "taxa_conversao (TikTok)", fonte: SHOP },

  // ───────── Já existe no BigQuery, falta tela
  { id: "custo_ads", nome: "Investimento em anúncios (GMV Max)", grupo: "Mídia e ROI", status: "novo_dado", formato: "brl", melhor: "neutro",
    definicao: "Gasto em mídia paga para impulsionar a live.", formula: "Σ custo_ads", fonte: PAINEL,
    nota: "Coluna existe, mas vem vazia: o card não está marcado na lâmina de GMV do painel (ver avisos da coleta). Tela pronta em Tráfego e anúncios." },
  { id: "roas", nome: "ROAS / ROI do GMV Max", grupo: "Mídia e ROI", status: "novo_dado", formato: "dec1", melhor: "maior",
    definicao: "Retorno de cada real investido em anúncios.", formula: "GMV ÷ custo_ads", fonte: PAINEL },
  { id: "trafego_pago", nome: "Mix de origem do tráfego", grupo: "Mídia e ROI", status: "ativo", formato: "pct", melhor: "neutro",
    definicao: "Quanto do GMV e das visualizações veio de Para Você, seguidores, anúncios, busca, vídeos...",
    formula: "GMV do canal ÷ GMV da live", fonte: "Painel da LIVE (vw_live_trafego)" },
  { id: "gmv_seguidores", nome: "GMV de seguidores × não seguidores", grupo: "Cliente e recorrência", status: "ativo", formato: "pct", melhor: "neutro",
    definicao: "Dependência da base própria versus aquisição de público novo.", formula: "GMV seguidores ÷ GMV",
    fonte: "Painel da LIVE (vw_live_seguidores)" },
  { id: "perfil_publico", nome: "Perfil da audiência", grupo: "Audiência", status: "ativo", formato: "pct", melhor: "neutro",
    definicao: "Gênero, idade e região de quem assiste.", formula: "distribuição por categoria", fonte: "Painel da LIVE (vw_live_publico)" },
  { id: "pico_1min", nome: "Visualizações no 1º minuto", grupo: "Audiência", status: "disponivel", formato: "int", melhor: "maior",
    definicao: "Força da abertura da live (aquecimento e divulgação prévia).", formula: "kpis.views_1min", fonte: PAINEL },
  { id: "produtos_top", nome: "GMV por produto e tempo fixado", grupo: "Produto", status: "ativo", formato: "brl", melhor: "maior",
    definicao: "Quais produtos vendem e quanto rendem por minuto fixado na tela.", formula: "GMV do produto ÷ minutos fixado",
    fonte: "Painel da LIVE (vw_live_produtos, vw_live_fixacoes)" },
  { id: "curva_minuto", nome: "Curva de GMV por minuto", grupo: "Produto", status: "disponivel", formato: "brl", melhor: "neutro",
    definicao: "Picos de venda ao longo da live e o produto fixado em cada momento.", formula: "gmv por minuto", fonte: "Painel da LIVE (vw_live_curva)" },
  { id: "temas_comentarios", nome: "Temas dos comentários", grupo: "Engajamento", status: "disponivel", formato: "int", melhor: "neutro",
    definicao: "Dúvidas de preço, frete, tamanho, estoque: o que o público pergunta.", formula: "contagem por tema",
    fonte: "Painel da LIVE (vw_live_comentarios)" },
  { id: "gmv_afiliados", nome: "Dependência de afiliados", grupo: "Lojas", status: "disponivel", formato: "pct", melhor: "neutro",
    definicao: "Parcela do GMV da loja vinda de afiliados.", formula: "GMV de afiliados ÷ GMV", fonte: SHOP },

  // ───────── Em construção: precisam de dado que ainda não está no banco (voltar a elas conforme os dados forem integrados)
  { id: "receita_agencia", nome: "Receita da Vitrine Live e take rate", grupo: "Gestão", status: "novo_dado", formato: "brl", melhor: "maior",
    definicao: "Fee fixo + comissão recebidos por cliente; take rate = receita ÷ GMV gerado.",
    formula: "Σ (fee + comissão) ; receita ÷ GMV", fonte: "Cadastro de contratos (a criar)",
    nota: "Transforma o GMV dos clientes no resultado da própria empresa." },
  { id: "custo_live", nome: "Custo por live e margem", grupo: "Gestão", status: "novo_dado", formato: "brl", melhor: "menor",
    definicao: "Apresentador, estúdio, equipe e frete de amostras por live; margem = receita − custo.",
    formula: "Σ custos da live", fonte: "Agenda/estúdios + financeiro (a criar)" },
  { id: "meta", nome: "Atingimento de meta", grupo: "Gestão", status: "novo_dado", formato: "pct", melhor: "maior",
    definicao: "GMV realizado contra a meta do mês por cliente/campanha.", formula: "GMV ÷ meta", fonte: "Cadastro de metas (a criar)" },
  { id: "aderencia_agenda", nome: "Aderência à agenda", grupo: "Gestão", status: "novo_dado", formato: "pct", melhor: "maior",
    definicao: "Lives realizadas sobre lives agendadas, e pontualidade do início.", formula: "realizadas ÷ agendadas",
    fonte: "Agenda de lives" },
  { id: "gmv_host", nome: "GMV por apresentador(a)", grupo: "Gestão", status: "novo_dado", formato: "brl", melhor: "maior",
    definicao: "Desempenho por host, para escala e treinamento.", formula: "GMV/hora por host", fonte: "De-para live × host (a criar)" },
  { id: "ocupacao_estudio", nome: "Ocupação de estúdios", grupo: "Gestão", status: "novo_dado", formato: "pct", melhor: "maior",
    definicao: "Horas de estúdio usadas sobre a capacidade.", formula: "horas ocupadas ÷ horas disponíveis",
    fonte: "Agenda de lives" },
  { id: "marca_campanha", nome: "GMV por marca e campanha", grupo: "Gestão", status: "novo_dado", formato: "brl", melhor: "maior",
    definicao: "Consolidar lojas e creators por marca e por campanha.", formula: "Σ GMV por marca/campanha",
    fonte: "De-para loja × creator × marca × campanha (a criar)" },
  { id: "recompra", nome: "Recompra e novos compradores", grupo: "Cliente e recorrência", status: "novo_dado", formato: "pct", melhor: "maior",
    definicao: "Parcela de compradores que já compraram antes; LTV por cliente final.", formula: "compradores recorrentes ÷ compradores",
    fonte: "Pedidos por comprador (API do TikTok Shop, por loja autorizada)" },
  { id: "cancelamento", nome: "Cancelamento e devolução por live", grupo: "Cliente e recorrência", status: "novo_dado", formato: "pct", melhor: "menor",
    definicao: "GMV bruto que não se confirmou, por live.", formula: "cancelado+devolvido ÷ GMV",
    fonte: "Pedidos (API do TikTok Shop)" },
  { id: "pcu", nome: "Pico de espectadores simultâneos", grupo: "Audiência", status: "novo_dado", formato: "int", melhor: "maior",
    definicao: "Maior audiência ao mesmo tempo (PCU), padrão de mercado para medir alcance de live.",
    formula: "máx(espectadores no minuto)", fonte: "Curva de espectadores do Painel (a coletar)" },
  { id: "custo_seguidor", nome: "Custo por novo seguidor / comprador", grupo: "Mídia e ROI", status: "novo_dado", formato: "brl2", melhor: "menor",
    definicao: "Investimento total da live dividido pelos seguidores ou compradores ganhos.", formula: "(ads + custo da live) ÷ novos seguidores",
    fonte: "Custo por live + Painel" },
  { id: "selos", nome: "Selos de produto na live", grupo: "Produto", status: "novo_dado", formato: "int", melhor: "maior",
    definicao: "Tempo com selo 'mais vendido' / 'em alta' durante a live.", formula: "minutos com selo",
    fonte: "Coletor durante a live (projeto à parte)" },
  { id: "multicanal", nome: "GMV multiplataforma", grupo: "Gestão", status: "novo_dado", formato: "brl", melhor: "maior",
    definicao: "Somar Shopee e Mercado Livre para ver o resultado total por cliente.", formula: "Σ GMV por plataforma",
    fonte: "Extração Shopee / Mercado Livre (a criar)" },
];

export const metrica = (id: string): Metrica => {
  const m = METRICAS.find((x) => x.id === id);
  if (!m) throw new Error(`Métrica desconhecida: ${id}`);
  return m;
};

export const STATUS_ROTULO: Record<Status, string> = {
  ativo: "No painel",
  disponivel: "Dado no BigQuery, falta tela",
  novo_dado: "Em construção",
};
