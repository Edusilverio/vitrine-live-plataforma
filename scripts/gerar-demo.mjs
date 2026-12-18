// Gera os dados fictícios da demo: .demo/dados.duckdb (no lugar do BigQuery) e .demo/firestore.json (no lugar do Firestore).
// Todas as empresas, marcas, pessoas, contas e números são inventados. As datas andam com o dia de hoje,
// então a demo sempre mostra os últimos meses e as próximas semanas.
//
//   node scripts/gerar-demo.mjs              gera de novo (apaga o que foi editado na demo)
//   node scripts/gerar-demo.mjs --se-faltar  só gera se não existir ou se foi gerado em outro dia
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { DuckDBInstance } from "@duckdb/node-api";

const PASTA = path.join(process.cwd(), ".demo");
const MARCA_DIA = path.join(PASTA, "gerado-em.txt");
const DIAS_HISTORICO = 200;
const SENHA_DEMO = "demo1234";

// ---------- datas (São Paulo, sem horário de verão) ----------
const agoraSP = () => new Date(Date.now() - 3 * 3_600_000);
const hoje = agoraSP().toISOString().slice(0, 10);
const somarDias = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
const diaSemana = (d) => new Date(d + "T12:00:00Z").getUTCDay(); // 0 = domingo
const instante = (d, h) => new Date(`${d}T${h}:00-03:00`);
const hora = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

if (process.argv.includes("--se-faltar") && fs.existsSync(MARCA_DIA) && fs.readFileSync(MARCA_DIA, "utf8").trim() === hoje
  && fs.existsSync(path.join(PASTA, "dados.duckdb")) && fs.existsSync(path.join(PASTA, "firestore.json"))) {
  console.log("Dados da demo já gerados hoje.");
  process.exit(0);
}

// ---------- sorteio com semente fixa (mesmos dados para o mesmo dia) ----------
let semente = Number(hoje.replaceAll("-", "")) % 2_147_483_647;
const rnd = () => { semente = (semente * 16807) % 2_147_483_647; return (semente - 1) / 2_147_483_646; };
const entre = (a, b) => a + rnd() * (b - a);
const inteiro = (a, b) => Math.floor(entre(a, b + 1));
const um = (l) => l[Math.floor(rnd() * l.length)];
const chance = (p) => rnd() < p;
const digitos = (n) => Array.from({ length: n }, () => inteiro(0, 9)).join("");
const r2 = (v) => Math.round(v * 100) / 100;

// ---------- cadastro fictício ----------
const MARCAS = [
  { id: "aurora", nome: "Aurora Cosméticos", conta: "auroracosmeticos", ticket: 89, forca: 1.6, produtos: ["Sérum Vitamina C", "Base Matte 24h", "Máscara de Cílios Volume", "Hidratante Facial FPS 30", "Kit Skincare Noite", "Batom Líquido Velvet", "Água Micelar 300 ml"] },
  { id: "lumi", nome: "Lumi Skincare", conta: "lumiskin", ticket: 119, forca: 1.3, produtos: ["Gel de Limpeza Suave", "Ácido Hialurônico 30 ml", "Protetor Solar Toque Seco", "Creme Área dos Olhos", "Tônico Equilibrante", "Kit Rotina Completa"] },
  { id: "bossa", nome: "Bossa Café", conta: "bossacafe", ticket: 54, forca: 0.9, produtos: ["Café Especial Moído 500 g", "Cápsulas Intenso (10 un.)", "Kit Degustação", "Café em Grãos Catuaí", "Prensa Francesa 600 ml"] },
  { id: "mare", nome: "Maré Moda Praia", conta: "maremodapraia", ticket: 139, forca: 1.1, produtos: ["Biquíni Lisboa", "Maiô Costas Nuas", "Saída de Praia Linho", "Chapéu de Palha", "Canga Estampada", "Biquíni Infantil"] },
  { id: "trilha", nome: "Trilha Outdoor", conta: "trilhaoutdoor", ticket: 199, forca: 0.8, produtos: ["Mochila 30 L", "Jaqueta Corta-Vento", "Garrafa Térmica 750 ml", "Bota de Caminhada", "Lanterna de Cabeça"] },
  { id: "petala", nome: "Pétala Perfumaria", conta: "petalaperfumes", ticket: 159, forca: 1.2, produtos: ["Eau de Parfum Jasmim 100 ml", "Body Splash Pêssego", "Kit Miniaturas", "Creme Hidratante Perfumado", "Perfume Masculino Cedro"] },
  { id: "nuvem", nome: "Casa Nuvem", conta: "casanuvem", ticket: 129, forca: 0.9, produtos: ["Jogo de Lençol 400 fios", "Travesseiro Viscoelástico", "Manta de Sofá", "Toalha de Banho Fio Egípcio", "Difusor de Aromas"] },
  { id: "ritmo", nome: "Ritmo Fitness", conta: "ritmofit", ticket: 99, forca: 1.0, produtos: ["Legging Cintura Alta", "Top de Treino", "Whey Baunilha 900 g", "Garrafa Squeeze", "Faixa Elástica (kit)"] },
  { id: "docevila", nome: "Doce Vila", conta: "docevila", ticket: 49, forca: 0.7, produtos: ["Caixa de Brigadeiros (12)", "Bolo no Pote", "Kit Páscoa", "Biscoitos Amanteigados", "Geleia Artesanal"] },
  { id: "brisa", nome: "Brisa Kids", conta: "brisakids", ticket: 79, forca: 0.8, produtos: ["Conjunto Moletom Infantil", "Pijama Estampado", "Tênis Infantil Luz", "Mochila Escolar", "Body Algodão (kit 3)"] },
  { id: "vertice", nome: "Vértice Calçados", conta: "verticecalcados", ticket: 229, forca: 1.0, produtos: ["Tênis Casual Couro", "Sandália Rasteira", "Bota Cano Curto", "Mocassim Clássico", "Tênis Corrida Leve"] },
  { id: "solesal", nome: "Sol & Sal Acessórios", conta: "solesal", ticket: 69, forca: 0.8, produtos: ["Brinco Argola Dourada", "Colar Pingente", "Óculos de Sol Gatinho", "Pulseira Riviera", "Bolsa Tiracolo"] },
];
// Lojas de shopping que fazem live com a agência (contas próprias, segmento "shopping").
const SHOPPINGS = [
  { nome: "Shopping Horizonte", contas: [["verticehorizonte", "Vértice Calçados Horizonte", "vertice"], ["solesalhorizonte", "Sol & Sal Horizonte", "solesal"], ["brisakidshorizonte", "Brisa Kids Horizonte", "brisa"]] },
  { nome: "Shopping Atlântico", contas: [["mareatlantico", "Maré Moda Praia Atlântico", "mare"], ["petalaatlantico", "Pétala Atlântico", "petala"], ["casanuvematlantico", "Casa Nuvem Atlântico", "nuvem"]] },
];
// Conta oficial de marca que vende em live, mas não aparece no export de lives (aparece só na Análise de produto).
const FORA_DA_BASE = { conta: "lumiskin.oficial", nome: "Lumi Skincare Oficial" };

const ESTUDIOS = [
  { id: "central", nome: "Estúdio Central", nomeCompleto: "Estúdio Central (sede)", categoria: "PROPRIO", ordem: 1, localizacao: "Sede · São Paulo", slots: 4, abre: "09:00", fecha: "23:00" },
  { id: "central-2", nome: "Estúdio Central 2", nomeCompleto: "Estúdio Central 2 (sede)", categoria: "PROPRIO", ordem: 2, localizacao: "Sede · São Paulo", slots: 3, abre: "09:00", fecha: "23:00" },
  { id: "horizonte", nome: "Estúdio Horizonte", nomeCompleto: "Estúdio no Shopping Horizonte", categoria: "SHOPPING", ordem: 3, localizacao: "Shopping Horizonte · Belo Horizonte", slots: 3, abre: "10:00", fecha: "22:00" },
  { id: "atlantico", nome: "Estúdio Atlântico", nomeCompleto: "Estúdio no Shopping Atlântico", categoria: "SHOPPING", ordem: 4, localizacao: "Shopping Atlântico · Rio de Janeiro", slots: 3, abre: "10:00", fecha: "22:00" },
  { id: "loja-parceira", nome: "Loja parceira", nomeCompleto: "Loja parceira (externo)", categoria: "EXTERNO", ordem: 5, localizacao: "Endereço do cliente", slots: 0 },
];
const DIAS = ["SEG", "TER", "QUA", "QUI", "SEX", "SAB", "DOM"];

const EQUIPE = [
  ["ana-ribeiro", "Ana Ribeiro", ["RESPONSAVEL_OPERACOES"], ["TODOS"], "colaborador"],
  ["bruno-tavares", "Bruno Tavares", ["ACCOUNT_MANAGER"], ["TODOS"], "colaborador"],
  ["camila-duarte", "Camila Duarte", ["ACCOUNT_MANAGER"], ["TODOS"], "colaborador"],
  ["diego-moraes", "Diego Moraes", ["LIVE_SELLER"], ["central", "central-2"], "colaborador"],
  ["elisa-fontes", "Elisa Fontes", ["LIVE_SELLER", "ESPECIALISTA"], ["TODOS"], "freelancer"],
  ["felipe-ramos", "Felipe Ramos", ["LIVE_SELLER"], ["horizonte"], "colaborador"],
  ["gabriela-lins", "Gabriela Lins", ["LIVE_SELLER"], ["atlantico"], "colaborador"],
  ["henrique-prado", "Henrique Prado", ["MODERADOR"], ["TODOS"], "colaborador"],
  ["isabela-rocha", "Isabela Rocha", ["MODERADOR", "ESPECIALISTA"], ["TODOS"], "freelancer"],
  ["joao-lemos", "João Lemos", ["TECNICO_AV"], ["central", "central-2"], "colaborador"],
  ["larissa-pires", "Larissa Pires", ["TECNICO_AV"], ["horizonte", "atlantico"], "colaborador"],
  ["mateus-andrade", "Mateus Andrade", ["ESPECIALISTA"], ["TODOS"], "freelancer"],
];
const nomesCom = (funcao, estudio) => EQUIPE.filter(([, , f, e]) => f.includes(funcao) && (e.includes("TODOS") || e.includes(estudio))).map(([, n]) => n);
const AMS = nomesCom("ACCOUNT_MANAGER", "central");

const USUARIOS = [
  ["admin@vitrinelive.demo", "Ana Ribeiro", "admin", {}],
  ["operacoes@vitrinelive.demo", "Bruno Tavares", "operacoes", {}],
  ["comercial@vitrinelive.demo", "Camila Duarte", "comercial", {}],
  ["estudio@vitrinelive.demo", "Diego Moraes", "equipe_estudio", { extras: ["central|feedback:preencher", "central|live:registrar_realizacao", "central-2|feedback:preencher", "central-2|live:registrar_realizacao"] }],
  ["cliente@vitrinelive.demo", "Cliente Aurora", "cliente", { grupos: ["marca:Aurora Cosméticos"] }],
];

// ---------- agenda (Firestore) e lives (BigQuery) ----------
const fsDocs = { estudios: {}, profissionais: {}, marcas: {}, feriados: {}, agenda: {}, bloqueios: {}, solicitacoes: {}, feedbacks: {}, ocorrencias: {}, comentarios: {}, notificacoes: {}, contas: {}, usuarios: {} };
const macro = [], vwLives = [], trafego = [], seguidores = [], produtosLive = [], publico = [], shopDiario = [], produtoDiario = [], videoDiario = [];
const contasMacro = new Map(); // conta → { nome, marca, forca }
for (const m of MARCAS) contasMacro.set(m.conta, { nome: m.nome, marca: m, forca: m.forca });
for (const s of SHOPPINGS) for (const [conta, nome, marcaId] of s.contas) contasMacro.set(conta, { nome, marca: MARCAS.find((m) => m.id === marcaId), forca: 0.5 });

const produtoIds = new Map(); // "marca|produto" → id
const idProduto = (m, p) => { const k = `${m.id}|${p}`; if (!produtoIds.has(k)) produtoIds.set(k, "17" + digitos(17)); return produtoIds.get(k); };
const gmvLiveDia = new Map(); // "conta|dia" → gmv

const CANAIS = [
  ["Para Você", null, 0.46], ["Seguindo", null, 0.14], ["Perfil", null, 0.09], ["Pesquisa", null, 0.08], ["Anúncios", null, 0.17], ["Outros", null, 0.06],
  ["Feed", "Para Você", 0.7], ["LIVE Center", "Para Você", 0.3], ["Anúncio de vídeo", "Anúncios", 0.65], ["GMV Max", "Anúncios", 0.35],
];
const REGIOES = ["São Paulo", "Rio de Janeiro", "Minas Gerais", "Bahia", "Paraná", "Rio Grande do Sul", "Pernambuco", "Ceará", "Santa Catarina", "Goiás"];
const IDADES = ["18-24", "25-34", "35-44", "45-54", "55+"];

function criarLive(conta, dia, inicioMin, duracaoMin, comPainel) {
  const c = contasMacro.get(conta);
  const m = c.marca;
  const fimDeSemana = [0, 6].includes(diaSemana(dia));
  const espectadores = Math.round(entre(900, 9000) * c.forca * (fimDeSemana ? 1.25 : 1) * entre(0.6, 1.5));
  const visualizacoes = Math.round(espectadores * entre(1.4, 2.1));
  const cliques = Math.round(visualizacoes * entre(0.04, 0.11));
  const pedidos = Math.round(cliques * entre(0.06, 0.2));
  const itens = Math.round(pedidos * entre(1.1, 1.6));
  const gmv = r2(itens * m.ticket * entre(0.8, 1.2));
  const room = "7" + digitos(18);
  const inicio = `${dia} ${hora(inicioMin + inteiro(-4, 12))}:00`;
  const nProdutos = Math.min(m.produtos.length, inteiro(3, m.produtos.length));
  macro.push({
    room_id: room, creator_usuario: conta, creator_nome: c.nome, titulo: um([`Ofertas da semana ${m.nome}`, `Live ${m.nome}: lançamentos`, `Esquenta de ofertas`, `${m.nome} ao vivo`, `Liquida ${m.nome}`]),
    data: dia, inicio_ts: inicio, duracao_s: duracaoMin * 60 + inteiro(-300, 600), gmv_atribuido: gmv, gmv_direto: r2(gmv * entre(0.75, 0.92)),
    itens_atribuidos: itens, pedidos_pagos: pedidos, clientes: Math.round(pedidos * entre(0.85, 0.97)), espectadores, visualizacoes,
    curtidas: Math.round(visualizacoes * entre(0.6, 2.4)), comentarios: Math.round(visualizacoes * entre(0.01, 0.05)), compartilhamentos: Math.round(visualizacoes * entre(0.002, 0.01)),
    novos_seguidores: Math.round(espectadores * entre(0.005, 0.02)), impressoes_produto: Math.round(visualizacoes * entre(0.4, 0.9)), cliques_produto: cliques,
    duracao_media_s: r2(entre(35, 130)), produtos: nProdutos, atualizado_em: `${somarDias(hoje, 0)} 01:20:00`,
  });
  gmvLiveDia.set(`${conta}|${dia}`, (gmvLiveDia.get(`${conta}|${dia}`) ?? 0) + gmv);
  if (!comPainel) return room;
  const gmvMax = chance(0.35);
  vwLives.push({ room_id: room, cliente: conta, data: dia, gmv_max: gmvMax, gmv, horas: r2(duracaoMin / 60), espectadores, visualizacoes, itens, custo_ads: gmvMax ? r2(gmv * entre(0.08, 0.22)) : null });
  for (const [canal, pai, peso] of CANAIS) {
    const base = pai ? CANAIS.find((x) => x[0] === pai)[2] * peso : peso;
    trafego.push({ room_id: room, cliente: conta, data: dia, canal, canal_pai: pai, gmv: r2(gmv * base * entre(0.8, 1.2)), impressoes: Math.round(visualizacoes * 3 * base), visualizacoes: Math.round(visualizacoes * base) });
  }
  const partes = [["Não seguidores", 0.62], ["Novos seguidores", 0.08], ["Já seguiam", 0.3]];
  for (const [grupo, p] of partes) seguidores.push({ room_id: room, cliente: conta, data: dia, grupo, gmv: r2(gmv * p), pedidos: Math.round(pedidos * p), compradores: Math.round(pedidos * p * 0.92), espectadores: Math.round(espectadores * p) });
  let resto = gmv, restoItens = itens;
  m.produtos.slice(0, nProdutos).forEach((p, i) => {
    const parte = i === nProdutos - 1 ? 1 : entre(0.2, 0.45);
    const g = i === nProdutos - 1 ? resto : r2(resto * parte), it = i === nProdutos - 1 ? restoItens : Math.round(restoItens * parte);
    resto = r2(resto - g); restoItens -= it;
    const imp = Math.round(visualizacoes * entre(0.1, 0.4)), cl = Math.round(imp * entre(0.03, 0.12));
    produtosLive.push({ room_id: room, cliente: conta, data: dia, produto_id: idProduto(m, p), nome: p, gmv: g, itens: it, impressoes: imp, cliques: cl, carrinho: Math.round(cl * entre(0.2, 0.5)),
      vezes_fixado: inteiro(0, 4), min_fixado: inteiro(0, 25), ctr: imp ? cl / imp : null, conversao: cl ? Math.min(1, it / cl) : null });
  });
  for (const perfil of ["Espectadores", "Compradores"]) {
    const total = perfil === "Espectadores" ? espectadores : Math.max(1, Math.round(pedidos * 0.92));
    const fem = m.id === "trilha" ? 0.45 : m.id === "vertice" ? 0.55 : 0.78;
    publico.push({ room_id: room, cliente: conta, data: dia, perfil, dimensao: "Gênero", categoria: "Feminino", qtd: Math.round(total * fem), pct: null });
    publico.push({ room_id: room, cliente: conta, data: dia, perfil, dimensao: "Gênero", categoria: "Masculino", qtd: total - Math.round(total * fem), pct: null });
    const pesos = [0.22, 0.36, 0.24, 0.12, 0.06];
    IDADES.forEach((cat, i) => publico.push({ room_id: room, cliente: conta, data: dia, perfil, dimensao: "Idade", categoria: cat, qtd: Math.round(total * pesos[i] * entre(0.85, 1.15)), pct: null }));
    const novos = entre(0.3, 0.6);
    publico.push({ room_id: room, cliente: conta, data: dia, perfil, dimensao: "Tipo de cliente", categoria: "Novos", qtd: Math.round(total * novos), pct: null });
    publico.push({ room_id: room, cliente: conta, data: dia, perfil, dimensao: "Tipo de cliente", categoria: "Recorrentes", qtd: total - Math.round(total * novos), pct: null });
    let sobra = 1;
    REGIOES.slice(0, 6).forEach((cat, i) => { const p = i === 0 ? entre(0.25, 0.4) : sobra * entre(0.15, 0.3); sobra -= p; publico.push({ room_id: room, cliente: conta, data: dia, perfil, dimensao: "Região", categoria: cat, qtd: null, pct: r2(p * 100) / 100 }); });
  }
  return room;
}

// Agenda: 60 dias para trás e 30 para a frente; cada live operada pela agência gera a live no TikTok (export de lives).
const HORARIOS = [[600, 120], [840, 120], [1110, 150], [1170, 150]];
const marcasDoEstudio = { central: MARCAS.slice(0, 8), "central-2": MARCAS.slice(4, 12), horizonte: MARCAS.filter((m) => ["vertice", "solesal", "brisa"].includes(m.id)), atlantico: MARCAS.filter((m) => ["mare", "petala", "nuvem"].includes(m.id)) };
const contaHorizonte = { vertice: "verticehorizonte", solesal: "solesalhorizonte", brisa: "brisakidshorizonte" };
const contaAtlantico = { mare: "mareatlantico", petala: "petalaatlantico", nuvem: "casanuvematlantico" };
let nAgenda = 0;
const roomPorItem = new Map();
for (let d = somarDias(hoje, -60); d <= somarDias(hoje, 30); d = somarDias(d, 1)) {
  const passado = d < hoje;
  for (const est of ["central", "central-2", "horizonte", "atlantico"]) {
    if (diaSemana(d) === 0 && est !== "central") continue;
    const usados = HORARIOS.filter(() => chance(est.startsWith("central") ? 0.55 : 0.35)).filter((h, i, l) => !(i > 0 && h[0] - (l[i - 1][0] + l[i - 1][1]) < 60));
    for (const [ini, dur] of usados) {
      const m = um(marcasDoEstudio[est]);
      const id = `AG-${d.replaceAll("-", "")}-${String(++nAgenda).padStart(4, "0")}`;
      const perto = !passado && (Date.parse(`${d}T${hora(ini)}:00-03:00`) - Date.now()) / 3_600_000 < 72;
      const status = passado ? (chance(0.06) ? "Cancelada" : "Realizada") : d <= somarDias(hoje, 7) ? (chance(0.8) ? "Confirmada" : "Planejada") : um(["Planejada", "Planejada", "Proposta", "Confirmada"]);
      const aDefinir = perto && chance(0.18);
      const item = {
        tipo: "LIVE", data: d, inicio: hora(ini), fim: hora(ini + dur), estudioId: est, marcaId: m.id, descricao: `Live ${m.nome}`, plataformas: ["TikTok Shop"], status,
        accountManager: um(AMS), observacoes: "", liveSeller: aDefinir ? "a definir" : um(nomesCom("LIVE_SELLER", est)),
        especialista: chance(0.6) ? um(nomesCom("ESPECIALISTA", est)) : "", moderador: aDefinir ? "" : um(nomesCom("MODERADOR", est)), tecnicoAV: aDefinir ? "" : um(nomesCom("TECNICO_AV", est)),
        equipeOriginal: "", motivoCancelamento: status === "Cancelada" ? um(["Cliente pediu para remarcar", "Produtos não chegaram a tempo"]) : "",
        origem: "demo", criadoPor: "admin@vitrinelive.demo", atualizadoPor: "admin@vitrinelive.demo", atualizadoEm: instante(somarDias(d, -5), "10:00"), vinculo: "auto", roomIds: [],
      };
      fsDocs.agenda[id] = item;
      if (status === "Realizada") {
        const conta = est === "horizonte" ? contaHorizonte[m.id] : est === "atlantico" ? contaAtlantico[m.id] : m.conta;
        roomPorItem.set(id, criarLive(conta, d, ini, dur, d <= somarDias(hoje, -2)));
      }
    }
  }
  // Slot oferecido e compromisso, de vez em quando.
  if (!passado && chance(0.15)) fsDocs.agenda[`SL-${d.replaceAll("-", "")}`] = { tipo: "SLOT", data: d, inicio: "16:30", fim: "18:30", estudioId: "central-2", marcaId: "", descricao: "Horário livre para oferecer às marcas", plataformas: [], status: "Disponível", accountManager: "", observacoes: "", liveSeller: "", especialista: "", moderador: "", tecnicoAV: "", equipeOriginal: "", motivoCancelamento: "", origem: "demo", criadoPor: "admin@vitrinelive.demo", atualizadoPor: "", atualizadoEm: null, vinculo: "auto", roomIds: [] };
}

// Lives que as marcas e lojas fazem por conta própria (sem estúdio da agência), em todo o histórico.
for (let d = somarDias(hoje, -DIAS_HISTORICO); d < hoje; d = somarDias(d, 1)) {
  for (const [conta, c] of contasMacro) {
    const prob = (d < somarDias(hoje, -60) ? 0.28 : 0.12) * c.forca;
    if (chance(prob)) criarLive(conta, d, um([660, 900, 1140, 1200, 1260]), um([90, 120, 180]), d <= somarDias(hoje, -2) && chance(0.9));
  }
}

// Lojas (Análise da loja), produtos por conta e vídeos: um registro por dia até D-1.
for (let d = somarDias(hoje, -DIAS_HISTORICO); d < hoje; d = somarDias(d, 1)) {
  for (const m of MARCAS) {
    const contas = [...contasMacro].filter(([, c]) => c.marca.id === m.id).map(([k]) => k);
    const live = contas.reduce((s, k) => s + (gmvLiveDia.get(`${k}|${d}`) ?? 0), 0);
    const video = r2(m.ticket * inteiro(0, 12) * m.forca), cartao = r2(m.ticket * inteiro(2, 25) * m.forca);
    const gmv = r2((live + video + cartao) * entre(1.08, 1.3));
    const visitantes = Math.round(gmv / m.ticket * entre(25, 60));
    shopDiario.push({ data: d, loja_nome: m.nome, gmv, gmv_live: r2(live), gmv_video: video, gmv_cartao: cartao, gmv_afiliados: r2(gmv * entre(0.15, 0.4)), gmv_real: 0,
      reembolsos: r2(gmv * entre(0.01, 0.06)), itens_vendidos: Math.round(gmv / m.ticket * 1.2), impressoes: visitantes * inteiro(8, 15), media_visitantes: visitantes, taxa_conversao: r2(entre(0.008, 0.035) * 10000) / 10000 });
    for (const conta of contas) {
      const gl = gmvLiveDia.get(`${conta}|${d}`) ?? 0;
      const gv = chance(0.5) ? r2(m.ticket * inteiro(0, 6)) : 0, gc = chance(0.6) ? r2(m.ticket * inteiro(0, 5)) : 0;
      const total = r2(gl + gv + gc);
      if (total > 0) produtoDiario.push({ data: d, creator_usuario: conta, creator_nome: contasMacro.get(conta).nome, produto_id: idProduto(m, m.produtos[0]),
        gmv_atribuido: total, gmv_atribuido_live: r2(gl), gmv_atribuido_video: gv, gmv_atribuido_cartao: gc, gmv_direto: r2(total * 0.85), pedidos_atribuidos: Math.round(total / m.ticket), itens_atribuidos: Math.round(total / m.ticket * 1.25) });
      for (let v = 0, n = inteiro(0, 3); v < n; v++) {
        const vis = Math.round(entre(200, 20000) * contasMacro.get(conta).forca), g = chance(0.25) ? r2(m.ticket * inteiro(1, 8)) : 0;
        videoDiario.push({ data: d, creator_usuario: conta, chave: `v${digitos(16)}`, visualizacoes: vis, gmv_atribuido: g, itens_atribuidos: Math.round(g / m.ticket),
          curtidas: Math.round(vis * entre(0.02, 0.09)), comentarios: Math.round(vis * entre(0.001, 0.006)), compartilhamentos: Math.round(vis * entre(0.0005, 0.003)) });
      }
    }
  }
  if (chance(0.3)) { const g = r2(entre(2000, 9000)); produtoDiario.push({ data: d, creator_usuario: FORA_DA_BASE.conta, creator_nome: FORA_DA_BASE.nome, produto_id: idProduto(MARCAS[1], MARCAS[1].produtos[1]), gmv_atribuido: g, gmv_atribuido_live: g, gmv_atribuido_video: 0, gmv_atribuido_cartao: 0, gmv_direto: r2(g * 0.9), pedidos_atribuidos: Math.round(g / 119), itens_atribuidos: Math.round(g / 100) }); }
}
for (const s of shopDiario) s.gmv_real = r2(s.gmv - s.gmv_afiliados);

// ---------- Firestore: cadastros, pós-live, usuários ----------
for (const e of ESTUDIOS) fsDocs.estudios[e.id] = {
  nome: e.nome, nomeCompleto: e.nomeCompleto, categoria: e.categoria, ordem: e.ordem, ativo: true, localizacao: e.localizacao, montagemMin: 60,
  horario: e.slots ? DIAS.filter((dd) => dd !== "DOM" || e.id === "central").map((dd) => `${dd}|${e.abre}|${dd === "DOM" ? "18:00" : e.fecha}|${dd === "DOM" ? 2 : e.slots}`) : [],
  excecoes: [], atualizadoEm: instante(somarDias(hoje, -90), "09:00"), atualizadoPor: "admin@vitrinelive.demo",
};
for (const [id, nome, funcoes, estudios, vinculo] of EQUIPE) fsDocs.profissionais[id] = {
  nome, email: `${id.replace("-", ".")}@vitrinelive.demo`, vinculo, funcoes, estudios, usuario: USUARIOS.find((u) => u[1] === nome)?.[0] ?? "", ativo: true,
};
MARCAS.forEach((m, i) => { fsDocs.marcas[m.id] = { nome: m.nome, grupo: `marca:${m.nome}`, accountManager: AMS[i % AMS.length], frequenciaSemanal: inteiro(1, 4), duracaoMin: 120, ativo: true, observacoes: "" }; });
for (const ano of [Number(hoje.slice(0, 4)) - 1, Number(hoje.slice(0, 4)), Number(hoje.slice(0, 4)) + 1])
  for (const [md, desc] of [["01-01", "Confraternização Universal"], ["04-21", "Tiradentes"], ["05-01", "Dia do Trabalho"], ["09-07", "Independência do Brasil"], ["10-12", "Nossa Senhora Aparecida"], ["11-02", "Finados"], ["11-15", "Proclamação da República"], ["11-20", "Dia da Consciência Negra"], ["12-25", "Natal"]])
    fsDocs.feriados[`${ano}-${md}`] = { descricao: desc, ativo: true };
fsDocs.bloqueios["BL-manutencao"] = { estudioId: "central-2", data: somarDias(hoje, 3), inicio: "09:00", fim: "13:00", motivo: "Manutenção da iluminação", criadoPor: "admin@vitrinelive.demo" };

// Contas: segmento (marca ou shopping) e grupo de cada conta do TikTok.
for (const m of MARCAS) fsDocs.contas[m.conta] = { segmento: "marca", grupo: m.nome, atualizadoEm: instante(somarDias(hoje, -30), "10:00"), atualizadoPor: "admin@vitrinelive.demo" };
for (const s of SHOPPINGS) for (const [conta] of s.contas) fsDocs.contas[conta] = { segmento: "shopping", grupo: s.nome, atualizadoEm: instante(somarDias(hoje, -30), "10:00"), atualizadoPor: "admin@vitrinelive.demo" };

// Pós-live: feedback da maior parte das lives realizadas nos últimos 30 dias, algumas ocorrências.
const AVAL = ["Ótima", "Ótima", "Boa", "Boa", "Boa", "Regular"];
let nOc = 0;
for (const [id, x] of Object.entries(fsDocs.agenda)) {
  if (x.tipo !== "LIVE" || x.status !== "Realizada" || x.data < somarDias(hoje, -30)) continue;
  const fimMs = instante(x.data, x.fim).getTime();
  if (chance(0.12)) continue; // sem feedback ainda (aparece como pendente ou atrasado)
  const atraso = um([0, 0, 2, 3, 5, 7, 12, 18]);
  const rascunho = chance(0.08);
  fsDocs.feedbacks[id] = {
    data: x.data, estudioId: x.estudioId, status: rascunho ? "Rascunho" : "Concluído", inicioReal: hora(Number(x.inicio.slice(0, 2)) * 60 + Number(x.inicio.slice(3)) + atraso), fimReal: x.fim,
    accountManagerReal: x.accountManager, responsavelOperacoesReal: "Ana Ribeiro", liveSellerReal: chance(0.1) ? um(nomesCom("LIVE_SELLER", x.estudioId)) : x.liveSeller,
    especialistaReal: x.especialista || "Não se aplica", moderadorReal: x.moderador, tecnicoAVReal: x.tecnicoAV,
    produtosDestaque: um(["Kit mais vendido da live", "Lançamento da coleção", "Produto da oferta relâmpago"]), ofertasDestaque: um(["Leve 3 pague 2", "Frete grátis acima de R$ 99", "Cupom de 15% na primeira hora"]),
    duvidasConsumidores: um(["Prazo de entrega", "Tamanhos disponíveis", "Como usar o produto"]), pontosPositivos: um(["Boa interação no chat", "Ritmo bom de ofertas", "Cenário bem montado"]),
    oportunidadesMelhoria: um(["Mostrar mais o produto de perto", "Responder o chat mais rápido", "Anunciar o cupom mais vezes"]), pendencias: "",
    avaliacaoGeral: um(AVAL), avaliacaoHost: um(AVAL), qualidadeTecnica: um(AVAL), engajamento: um(["Alto", "Médio", "Médio", "Baixo"]),
    preenchidoPor: "estudio@vitrinelive.demo", concluidoEm: rascunho ? null : new Date(fimMs + entre(1, 30) * 3_600_000),
    atualizadoEm: new Date(fimMs + 3_600_000), atualizadoPor: "estudio@vitrinelive.demo", historico: [],
  };
  if (chance(0.12)) {
    const categoria = um(["Técnica", "Operacional", "Plataforma", "Cliente"]);
    const tipos = { Técnica: ["Problema de conexão", "Áudio", "Iluminação"], Operacional: ["Atraso", "Produtos indisponíveis"], Plataforma: ["Instabilidade"], Cliente: ["Atraso no envio de materiais"] }[categoria];
    const situacao = um(["Resolvido", "Resolvido", "Parcialmente resolvido", "Pendente"]);
    fsDocs.ocorrencias[`OC-${++nOc}`] = {
      liveId: id, data: x.data, estudioId: x.estudioId, categoria, tipo: um(tipos), impacto: um(["Sem impacto na transmissão", "Comprometimento da qualidade", "Atraso no início"]), minutosPerdidos: inteiro(0, 15),
      descricao: "Ocorrência registrada na demo.", acaoRealizada: "Equipe técnica ajustou durante a live.", situacao,
      acaoPendente: situacao === "Resolvido" ? "" : "Revisar o equipamento antes da próxima live", responsavel: situacao === "Resolvido" ? "" : "operacoes@vitrinelive.demo",
      responsavelNome: situacao === "Resolvido" ? "" : "Bruno Tavares", prazo: situacao === "Resolvido" ? "" : somarDias(hoje, inteiro(-2, 5)),
      registradoPor: "estudio@vitrinelive.demo", criadoEm: new Date(fimMs + 1_800_000), atualizadoEm: new Date(fimMs + 1_800_000), historico: [],
    };
  }
}

// Solicitações em aberto (pedidos de nova live) e alguns avisos no sininho.
for (let i = 1; i <= 3; i++) {
  const m = MARCAS[i], d = somarDias(hoje, 8 + i * 2);
  fsDocs.solicitacoes[`SOL-demo-${i}`] = {
    tipo: "NOVA_LIVE", status: i === 3 ? "Contraproposta" : "Pendente", solicitante: "comercial@vitrinelive.demo", solicitanteNome: "Camila Duarte", liveId: "", marcaId: m.id, estudioId: "central",
    data: d, inicio: "15:00", fim: "17:00", plataformas: ["TikTok Shop"], accountManager: "Camila Duarte", observacoes: "Lançamento de coleção", justificativa: "", anterior: "", versaoLive: "",
    contraproposta: i === 3 ? JSON.stringify({ data: d, inicio: "16:00", fim: "18:00", estudioId: "central-2" }) : "", responsavel: "", responsavelNome: "", motivoDecisao: "",
    vencimento: new Date(Date.now() + 20 * 3_600_000), criadoEm: new Date(Date.now() - 4 * 3_600_000), atualizadoEm: new Date(Date.now() - 4 * 3_600_000), decididoEm: null, versao: 1, historico: [],
  };
}
for (const [i, [titulo, texto, link]] of [["Nova solicitação de live", "Camila Duarte pediu uma live de Lumi Skincare.", "/agenda/solicitacoes"], ["Feedback pendente", "Há lives realizadas aguardando feedback.", "/agenda/poslive"]].entries())
  fsDocs.notificacoes[`NT-${i}`] = { para: "admin@vitrinelive.demo", titulo, texto, link, criadoEm: new Date(Date.now() - (i + 1) * 3_600_000), lida: false };

const hash = bcrypt.hashSync(SENHA_DEMO, 10);
for (const [email, nome, perfil, extra] of USUARIOS) fsDocs.usuarios[email] = {
  email, nome, ativo: true, trocarSenha: false, senhaHash: hash, creators: [], grupos: extra.grupos ?? [], extras: extra.extras ?? [], retirados: [],
  verValores: true, verLojas: true, perfil, papel: perfil === "admin" ? "admin" : perfil === "cliente" ? "cliente" : "operacao",
  criadoEm: instante(somarDias(hoje, -120), "09:00"), criadoPor: "admin@vitrinelive.demo", historico: [],
};

// ---------- gravação ----------
fs.mkdirSync(PASTA, { recursive: true });
// Datas no formato { $data } (JSON.stringify chamaria toJSON antes de qualquer replacer).
const comDatas = (o) => (o instanceof Date ? { $data: o.toISOString() } : Array.isArray(o) ? o.map(comDatas) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, comDatas(v)])) : o);
fs.writeFileSync(path.join(PASTA, "firestore.json"), JSON.stringify(comDatas(fsDocs)));

const ARQ = path.join(PASTA, "dados.duckdb");
for (const f of [ARQ, ARQ + ".wal"]) fs.rmSync(f, { force: true });
const db = await DuckDBInstance.create(ARQ);
const con = await db.connect();
const TABELAS = {
  macro_lives: ["room_id VARCHAR", "creator_usuario VARCHAR", "creator_nome VARCHAR", "titulo VARCHAR", "data DATE", "inicio_ts TIMESTAMP", "duracao_s BIGINT", "gmv_atribuido DOUBLE", "gmv_direto DOUBLE", "itens_atribuidos BIGINT", "pedidos_pagos BIGINT", "clientes BIGINT", "espectadores BIGINT", "visualizacoes BIGINT", "curtidas BIGINT", "comentarios BIGINT", "compartilhamentos BIGINT", "novos_seguidores BIGINT", "impressoes_produto BIGINT", "cliques_produto BIGINT", "duracao_media_s DOUBLE", "produtos BIGINT", "atualizado_em TIMESTAMP"],
  vw_lives: ["room_id VARCHAR", "cliente VARCHAR", "data DATE", "gmv_max BOOLEAN", "gmv DOUBLE", "horas DOUBLE", "espectadores BIGINT", "visualizacoes BIGINT", "itens BIGINT", "custo_ads DOUBLE"],
  vw_live_trafego: ["room_id VARCHAR", "cliente VARCHAR", "data DATE", "canal VARCHAR", "canal_pai VARCHAR", "gmv DOUBLE", "impressoes BIGINT", "visualizacoes BIGINT"],
  vw_live_seguidores: ["room_id VARCHAR", "cliente VARCHAR", "data DATE", "grupo VARCHAR", "gmv DOUBLE", "pedidos BIGINT", "compradores BIGINT", "espectadores BIGINT"],
  vw_live_produtos: ["room_id VARCHAR", "cliente VARCHAR", "data DATE", "produto_id VARCHAR", "nome VARCHAR", "gmv DOUBLE", "itens BIGINT", "impressoes BIGINT", "cliques BIGINT", "carrinho BIGINT", "vezes_fixado BIGINT", "min_fixado BIGINT", "ctr DOUBLE", "conversao DOUBLE"],
  vw_live_publico: ["room_id VARCHAR", "cliente VARCHAR", "data DATE", "perfil VARCHAR", "dimensao VARCHAR", "categoria VARCHAR", "qtd DOUBLE", "pct DOUBLE"],
  vw_shop_diario: ["data DATE", "loja_nome VARCHAR", "gmv DOUBLE", "gmv_live DOUBLE", "gmv_video DOUBLE", "gmv_cartao DOUBLE", "gmv_afiliados DOUBLE", "gmv_real DOUBLE", "reembolsos DOUBLE", "itens_vendidos BIGINT", "impressoes BIGINT", "media_visitantes BIGINT", "taxa_conversao DOUBLE"],
  vw_produto_diario: ["data DATE", "creator_usuario VARCHAR", "creator_nome VARCHAR", "produto_id VARCHAR", "gmv_atribuido DOUBLE", "gmv_atribuido_live DOUBLE", "gmv_atribuido_video DOUBLE", "gmv_atribuido_cartao DOUBLE", "gmv_direto DOUBLE", "pedidos_atribuidos BIGINT", "itens_atribuidos BIGINT"],
  vw_video_diario: ["data DATE", "creator_usuario VARCHAR", "chave VARCHAR", "visualizacoes BIGINT", "gmv_atribuido DOUBLE", "itens_atribuidos BIGINT", "curtidas BIGINT", "comentarios BIGINT", "compartilhamentos BIGINT"],
};
const DADOS = { macro_lives: macro, vw_lives: vwLives, vw_live_trafego: trafego, vw_live_seguidores: seguidores, vw_live_produtos: produtosLive, vw_live_publico: publico, vw_shop_diario: shopDiario, vw_produto_diario: produtoDiario, vw_video_diario: videoDiario };
for (const [nome, cols] of Object.entries(TABELAS)) {
  await con.run(`CREATE TABLE ${nome} (${cols.join(", ")})`);
  const arq = path.join(PASTA, `${nome}.ndjson`);
  fs.writeFileSync(arq, DADOS[nome].map((l) => JSON.stringify(l)).join("\n"));
  const colunas = Object.fromEntries(cols.map((c) => c.split(" ")));
  await con.run(`INSERT INTO ${nome} SELECT * FROM read_json('${arq.replaceAll("\\", "/")}', format = 'newline_delimited', columns = ${JSON.stringify(colunas).replaceAll('"', "'")})`);
  fs.rmSync(arq);
}
// Export de período da Análise da loja (só usado quando não há dias carregados): mesma estrutura do diário.
await con.run(`CREATE TABLE shop_lojas AS SELECT DATE '${somarDias(hoje, -28)}' AS periodo_inicio, DATE '${hoje}' AS periodo_fim, TIMESTAMP '${hoje} 01:30:00' AS exportado_em, * EXCLUDE (data) FROM vw_shop_diario WHERE FALSE`);
await con.run(`CREATE MACRO safe_divide(a, b) AS CASE WHEN b IS NULL OR b = 0 THEN NULL ELSE a / b END`);
con.closeSync();
fs.writeFileSync(MARCA_DIA, hoje);
console.log(`Demo gerada para ${hoje}: ${macro.length} lives, ${produtosLive.length} produtos em lives, ${shopDiario.length} dias × loja, ${Object.keys(fsDocs.agenda).length} itens de agenda, ${Object.keys(fsDocs.feedbacks).length} feedbacks.`);
console.log(`Login: admin@vitrinelive.demo (ou operacoes@, comercial@, estudio@, cliente@) · senha ${SENHA_DEMO}`);
