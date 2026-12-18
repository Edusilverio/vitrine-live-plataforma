// Permissões e perfis de acesso. Sem "server-only": a tela de usuários usa o catálogo no navegador.
//
// Modelo (15/12/2026): cada usuário tem um PERFIL (modelo de acesso) e só guarda o que difere dele:
// "extras" (concedidas a mais) e "retirados" (tiradas do perfil). As chaves são texto:
//   "agenda:ver"                       permissão geral
//   "<estudioId>|live:cadastrar"       permissão de uma ação num estúdio
//   "*|live:cadastrar"                 (só em perfis) a ação em todos os estúdios, inclusive os criados depois
// Ação por estúdio exige as duas coisas: a permissão geral e a do estúdio.
// Root = acesso principal definido no servidor: tem tudo e não aparece para edição.

export type Permissao = string;

export type ItemPermissao = {
  id: Permissao;
  nome: string;
  ajuda: string;
  /** Também é dada por estúdio (matriz estúdio × ação). */
  porEstudio?: boolean;
};

export type AreaPermissao = {
  id: string;
  nome: string;
  descricao: string;
  /** Telas ainda não lançadas: a permissão já pode ser definida e passa a valer quando a tela chegar. */
  emBreve?: boolean;
  itens: ItemPermissao[];
};

export const AREAS: AreaPermissao[] = [
  {
    id: "resultados", nome: "Painéis de resultados", descricao: "Dashboards de lives, vendas, vídeos e lojas",
    itens: [
      { id: "macro:ver", nome: "Ver painéis de resultados", ajuda: "Visão geral, Lives, Vendas, Carteira, Creators e as demais páginas de resultado" },
      { id: "valores:ver", nome: "Ver valores em R$", ajuda: "GMV, ticket e GMV por hora. Sem isso, os valores aparecem como “–”" },
      { id: "lojas:ver", nome: "Ver a página Lojas", ajuda: "Mostra a marca inteira no TikTok Shop, sem filtro por shopping. Exige ver valores em R$" },
      { id: "kpis:ver", nome: "Ver o catálogo de KPIs", ajuda: "Definição e fórmula de cada indicador" },
      { id: "dados:exportar", nome: "Exportar relatórios", ajuda: "Botões Excel, Google Sheets e PDF das páginas" },
    ],
  },
  {
    id: "cadastros", nome: "Cadastros", descricao: "Contas, clientes e metas",
    itens: [
      { id: "contas:editar", nome: "Editar o Cadastro de contas", ajuda: "Segmento (shopping ou marca) e grupo de cada conta" },
      { id: "dados:editar", nome: "Editar metas e de-para", ajuda: "Cadastros de metas e ligações entre lojas, creators e campanhas" },
    ],
  },
  {
    id: "consulta", nome: "Agenda: consulta e acompanhamento", descricao: "Ver a agenda e acompanhar as lives", emBreve: true,
    itens: [
      { id: "agenda:ver", nome: "Ver a agenda", ajuda: "Lives, bloqueios e compromissos de todos os estúdios" },
      { id: "agenda:painel", nome: "Ver o painel da operação", ajuda: "Indicadores de ocupação e de realização da agenda" },
      { id: "estudios:ver", nome: "Ver os estúdios", ajuda: "Cadastro, horários e capacidade dos estúdios" },
      { id: "slots:consultar", nome: "Consultar horários livres", ajuda: "Disponibilidade de slots por estúdio e dia" },
      { id: "alertas:ver", nome: "Ver alertas", ajuda: "Pendências com prazo (preparação, feedback, solicitações)" },
      { id: "historico:ver", nome: "Ver o histórico", ajuda: "Quem alterou cada live, quando e o que mudou" },
      { id: "comentar", nome: "Comentar nas lives", ajuda: "Escrever comentários na ficha da live" },
    ],
  },
  {
    id: "solicitacoes", nome: "Solicitações", descricao: "Pedidos de nova live, alteração e cancelamento", emBreve: true,
    itens: [
      { id: "solicitacao:live", nome: "Solicitar live", ajuda: "Pedir uma live nova, com pré-reserva do horário" },
      { id: "solicitacao:alteracao", nome: "Solicitar alteração", ajuda: "Pedir mudança de data, horário ou estúdio" },
      { id: "solicitacao:cancelamento", nome: "Solicitar cancelamento", ajuda: "Pedir o cancelamento de uma live" },
      { id: "solicitacao:aprovar", nome: "Aprovar solicitações", ajuda: "Aceitar ou recusar os pedidos" },
      { id: "solicitacao:contrapropor", nome: "Propor outro horário", ajuda: "Responder um pedido com uma contraproposta" },
    ],
  },
  {
    id: "operacao", nome: "Operação por estúdio", descricao: "Cadastrar e mudar lives (também por estúdio, na matriz abaixo)", emBreve: true,
    itens: [
      { id: "live:cadastrar", nome: "Cadastrar live", ajuda: "Criar live na agenda", porEstudio: true },
      { id: "live:cadastrar_excecao", nome: "Cadastrar live fora da regra", ajuda: "Criar live fora do horário ou da antecedência, com justificativa", porEstudio: true },
      { id: "live:editar", nome: "Editar live", ajuda: "Mudar dados, equipe e horário", porEstudio: true },
      { id: "live:editar_excecao", nome: "Editar live fora da regra", ajuda: "Mudar live com menos de 48 h de antecedência, com justificativa", porEstudio: true },
      { id: "live:cancelar", nome: "Cancelar live", ajuda: "Cancelar dentro da regra de antecedência", porEstudio: true },
      { id: "live:cancelar_excecao", nome: "Cancelar live fora da regra", ajuda: "Cancelar com menos de 48 h, com justificativa", porEstudio: true },
      { id: "live:autorizar_cancelamento", nome: "Autorizar cancelamento", ajuda: "Confirmar cancelamentos pedidos por outras pessoas", porEstudio: true },
      { id: "live:registrar_realizacao", nome: "Marcar live como realizada", ajuda: "Registrar que a live aconteceu", porEstudio: true },
      { id: "live:cadastrar_externa", nome: "Cadastrar live externa", ajuda: "Live fora dos estúdios da agência" },
      { id: "slots:bloquear", nome: "Bloquear horários", ajuda: "Reservar ou fechar horários de um estúdio" },
      { id: "marca:cadastrar", nome: "Cadastrar marca", ajuda: "Incluir marca nova para agendar" },
    ],
  },
  {
    id: "poslive", nome: "Pós-live", descricao: "Feedback e ocorrências depois da live", emBreve: true,
    itens: [
      { id: "feedback:preencher", nome: "Preencher feedback", ajuda: "Horário e equipe reais, avaliações e ocorrências", porEstudio: true },
      { id: "feedback:editar", nome: "Editar feedback", ajuda: "Corrigir um feedback já enviado", porEstudio: true },
      { id: "feedback:ver", nome: "Ver feedbacks", ajuda: "Ler os feedbacks e as ocorrências das lives" },
    ],
  },
  {
    id: "gestao", nome: "Configuração da operação", descricao: "Estúdios, horários, alertas e importação", emBreve: true,
    itens: [
      { id: "estudios:configurar", nome: "Configurar estúdios", ajuda: "Cadastrar estúdios, capacidade e equipe fixa" },
      { id: "horarios:configurar", nome: "Configurar horários", ajuda: "Horário de cada estúdio, exceções e feriados" },
      { id: "alertas:configurar", nome: "Configurar alertas", ajuda: "Prazos e regras dos alertas" },
      { id: "agenda:importar", nome: "Importar agenda", ajuda: "Trazer lives de uma planilha" },
      { id: "agenda:publicar", nome: "Publicar agenda", ajuda: "Liberar a agenda da semana para a equipe" },
      { id: "agenda:exportar", nome: "Exportar agenda", ajuda: "Baixar a agenda em planilha" },
    ],
  },
  {
    id: "administracao", nome: "Administração", descricao: "Usuários, perfis e acessos",
    itens: [
      { id: "usuarios:gerenciar", nome: "Gerenciar usuários", ajuda: "Criar, editar, bloquear e excluir usuários (só com permissões que a própria pessoa tem)" },
      { id: "perfis:gerenciar", nome: "Gerenciar perfis", ajuda: "Criar e editar os perfis de acesso" },
      { id: "usuarios:admins", nome: "Gerenciar administradores", ajuda: "Editar quem também gerencia usuários" },
    ],
  },
];

/** Permissões de áreas "em breve" cujas telas já existem (fase 1, 15/12/2026: estúdios, horários, feriados e marcas). */
export const JA_VALEM = new Set<Permissao>([
  "estudios:ver", "estudios:configurar", "horarios:configurar", "marca:cadastrar",
  // fase 2 (agenda)
  "agenda:ver", "slots:consultar", "slots:bloquear", "live:cadastrar", "live:cadastrar_excecao", "live:editar", "live:editar_excecao",
  "live:cancelar", "live:cancelar_excecao", "live:registrar_realizacao", "live:cadastrar_externa",
  // fase 4 (solicitações e avisos)
  "solicitacao:live", "solicitacao:alteracao", "solicitacao:cancelamento", "solicitacao:aprovar", "solicitacao:contrapropor",
  // fase 5 (pós-live e comentários)
  "feedback:preencher", "feedback:editar", "feedback:ver", "comentar",
]);
export const emBreve = (a: AreaPermissao, i: ItemPermissao) => !!a.emBreve && !JA_VALEM.has(i.id);

export const TODAS: Permissao[] = AREAS.flatMap((a) => a.itens.map((i) => i.id));
export const POR_ESTUDIO: Permissao[] = AREAS.flatMap((a) => a.itens.filter((i) => i.porEstudio).map((i) => i.id));
export const NOME_PERMISSAO: Record<string, string> = Object.fromEntries(AREAS.flatMap((a) => a.itens.map((i) => [i.id, i.nome])));

export type Perfil = {
  id: string;
  nome: string;
  descricao: string;
  /** Exige shoppings/marcas no cadastro: nunca vê "tudo" (clientes). */
  restrito: boolean;
  /** Chaves de permissão (gerais e por estúdio). */
  chaves: string[];
  /** Perfil que vem com o sistema (pode ser editado, não excluído). */
  padrao: boolean;
};

const resultados = ["macro:ver", "valores:ver", "lojas:ver", "kpis:ver", "dados:exportar"];
const consulta = ["agenda:ver", "agenda:painel", "estudios:ver", "slots:consultar", "alertas:ver", "historico:ver", "comentar"];
const opEstudio = POR_ESTUDIO.filter((p) => p.startsWith("live:"));
const todosEstudios = (ps: string[]) => ps.map((p) => `*|${p}`);

/** Perfis que vêm com o sistema. Ficam no Firestore depois da primeira edição; até lá valem estes. */
export const PERFIS_PADRAO: Perfil[] = [
  {
    id: "admin", nome: "Administrador", descricao: "Tudo, inclusive usuários e perfis (menos outros administradores)", restrito: false, padrao: true,
    chaves: [...TODAS.filter((p) => p !== "usuarios:admins"), ...todosEstudios(POR_ESTUDIO)],
  },
  {
    id: "operacoes", nome: "Operações", descricao: "Agenda, estúdios, solicitações e pós-live de todos os estúdios", restrito: false, padrao: true,
    chaves: [...resultados, ...consulta, "solicitacao:live", "solicitacao:alteracao", "solicitacao:cancelamento", "solicitacao:aprovar", "solicitacao:contrapropor",
      ...AREAS.find((a) => a.id === "operacao")!.itens.map((i) => i.id), "feedback:preencher", "feedback:editar", "feedback:ver",
      "estudios:configurar", "horarios:configurar", "alertas:configurar", "agenda:importar", "agenda:publicar", "agenda:exportar", ...todosEstudios(POR_ESTUDIO)],
  },
  {
    id: "comercial", nome: "Comercial", descricao: "Resultados e pedidos de live para as marcas", restrito: false, padrao: true,
    chaves: [...resultados, "agenda:ver", "estudios:ver", "slots:consultar", "alertas:ver", "comentar", "solicitacao:live", "solicitacao:alteracao", "solicitacao:cancelamento", "feedback:ver"],
  },
  {
    id: "gestor", nome: "Gestor", descricao: "Todos os painéis e os cadastros de contas e metas", restrito: false, padrao: true,
    chaves: [...resultados, "contas:editar", "dados:editar", "agenda:ver", "agenda:painel", "feedback:ver"],
  },
  {
    id: "gestor_estudio", nome: "Gestor de estúdio", descricao: "Opera a agenda dos estúdios marcados", restrito: false, padrao: true,
    chaves: [...resultados, ...consulta, "solicitacao:aprovar", "solicitacao:contrapropor", ...opEstudio, "slots:bloquear", "feedback:preencher", "feedback:editar", "feedback:ver"],
  },
  {
    id: "equipe_estudio", nome: "Equipe de estúdio", descricao: "Vê a agenda e preenche o pós-live dos estúdios marcados", restrito: false, padrao: true,
    chaves: ["macro:ver", "agenda:ver", "estudios:ver", "alertas:ver", "comentar", "live:registrar_realizacao", "feedback:preencher", "feedback:ver"],
  },
  {
    id: "operacao", nome: "Operação (só leitura)", descricao: "Todos os painéis de resultados, sem editar nada", restrito: false, padrao: true,
    chaves: [...resultados],
  },
  {
    id: "cliente", nome: "Cliente", descricao: "Administração de shopping ou marca: só os shoppings e marcas marcados", restrito: true, padrao: true,
    chaves: ["macro:ver", "valores:ver", "kpis:ver", "dados:exportar"],
  },
];

/** O que decide o acesso de uma pessoa. */
export type Acessos = { root: boolean; base: string[]; extras: string[]; retirados: string[] };

/** Tem a permissão? Com estudio, exige também a autorização naquele estúdio. */
export function pode(a: Acessos, permissao: Permissao, estudio?: string): boolean {
  if (a.root) return true;
  const ret = a.retirados.includes(permissao);
  const geral = !ret && (a.extras.includes(permissao) || a.base.includes(permissao));
  if (!geral || estudio === undefined) return geral;
  const k = `${estudio}|${permissao}`;
  if (a.retirados.includes(k)) return false;
  return a.extras.includes(k) || a.base.includes(k) || a.base.includes(`*|${permissao}`);
}

/**
 * Conjunto concreto de chaves (gerais + "estudio|ação"), com o "*" do perfil aberto nos estúdios existentes.
 * É o que a tela mostra e o que se compara ao salvar.
 */
export function expandir(chaves: string[], estudios: string[]): Set<string> {
  const s = new Set<string>();
  for (const k of chaves) {
    if (k.startsWith("*|")) for (const e of estudios) s.add(`${e}|${k.slice(2)}`);
    else s.add(k);
  }
  return s;
}

export function efetivas(a: Acessos, estudios: string[]): Set<string> {
  if (a.root) return expandir([...TODAS, ...todosEstudios(POR_ESTUDIO)], estudios);
  const s = expandir([...a.base, ...a.extras], estudios);
  for (const r of a.retirados) s.delete(r);
  return s;
}
