// Modelos de relatório do painel de IA (sem "server-only": o painel mostra a lista no navegador).

export type Preset = { id: string; nome: string; nivel: "basico" | "avancado"; pedido: string };

export const PRESETS: Preset[] = [
  { id: "resumo", nome: "Resumo do período", nivel: "basico",
    pedido: "Resumo executivo do período: GMV total das lojas (e GMV real, sem afiliados), divisão LIVE / vídeo / cartão, número de lives, horas de live, GMV das lives, as 5 lojas e os 5 creators que mais venderam, e 3 destaques." },
  { id: "lives", nome: "Desempenho das lives", nivel: "basico",
    pedido: "Desempenho das lives no período: quantidade, horas, GMV atribuído, itens, GMV por hora, ticket médio, espectadores e CTR. Mostre a evolução por dia (gráfico) e as 10 melhores lives." },
  { id: "creators", nome: "Ranking de creators", nivel: "basico",
    pedido: "Ranking dos creators no período: lives, horas, GMV atribuído, GMV por hora, itens e ticket médio. Gráfico de barras com os 10 primeiros." },
  { id: "lojas", nome: "Lojas (TikTok Shop)", nivel: "basico",
    pedido: "Vendas por loja no período: GMV, GMV real (sem afiliados), GMV de LIVE, vídeo e cartão, itens e reembolsos. Inclua as lojas que só aparecem no relatório personalizado." },
  { id: "produtos", nome: "Produtos mais vendidos", nivel: "basico",
    pedido: "Os produtos mais vendidos no período: GMV atribuído (LIVE, vídeo, cartão), itens, visualizações, CTR, a loja e o creator que mais vendeu cada um." },
  { id: "videos", nome: "Vídeos", nivel: "basico",
    pedido: "Desempenho dos vídeos no período: GMV atribuído, visualizações, itens, CTR; os 10 vídeos que mais venderam e os creators com mais vídeos vendendo." },
  { id: "comparativo", nome: "Comparativo com o período anterior", nivel: "avancado",
    pedido: "Compare o período com o período anterior de mesmo tamanho: GMV, lives, horas, GMV por hora, ticket, itens, por loja e por creator. Explique o que puxou a alta ou a queda, com números." },
  { id: "diagnostico", nome: "Diagnóstico das lives", nivel: "avancado",
    pedido: "Diagnóstico das lives do período: melhores horários e dias da semana, duração ideal, origem do tráfego que mais converte, produtos que mais venderam quando fixados, e recomendações práticas com base nos dados." },
  { id: "comentarios", nome: "O que o público comentou", nivel: "avancado",
    pedido: "Análise dos comentários das lives do período: principais temas, dúvidas e objeções recorrentes, por creator, e o que isso sugere para as próximas lives. Cite exemplos curtos (sem dados pessoais)." },
  { id: "projeto", nome: "Fechamento de projeto especial", nivel: "avancado",
    pedido: "Fechamento consultivo e condensado de um projeto especial a partir do briefing e dos anexos: resumo executivo (até 5 conclusões com o número de cada uma); ficha do projeto e das fontes (até 8 linhas: só os números que sustentam as conclusões e os que a lâmina do cliente chama diferente); jornada (mídia → audiência → engajamento → tráfego → leads ou vendas) em tabela, com os indicadores derivados (fórmula em texto) e onde se perdeu mais gente; diagnóstico qualitativo separando evidência de hipótese; Repetir / Ajustar / Testar; benchmark só no que é comparável; respostas ao briefing; proposta para os próximos projetos; lacunas de dados e próximos passos; no fim, \"Para uso interno\" com o que for só para a agência (ex.: modelo de fechamento)." },
  { id: "livre", nome: "Pedido livre", nivel: "avancado", pedido: "" },
];

export type PeriodoIA = { id: string; nome: string };
export const PERIODOS: PeriodoIA[] = [
  { id: "7d", nome: "Últimos 7 dias" }, { id: "28d", nome: "Últimos 28 dias" },
  { id: "mes", nome: "Este mês" }, { id: "mes_ant", nome: "Mês passado" }, { id: "custom", nome: "Personalizado" },
];
