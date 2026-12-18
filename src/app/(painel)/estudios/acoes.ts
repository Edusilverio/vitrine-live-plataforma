"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";
import { lerChave } from "@/lib/dados/contas";
import {
  apagar, dataValida, DIAS, FUNCOES, gravar, gravarExcecoes, gravarHorario, horaValida, listarEstudios, listarMarcas, listarProfissionais,
  NOME_CATEGORIA, NOME_DIA, NOME_FUNCAO, type Categoria, type Excecao, type Funcao, type HorarioDia,
} from "@/lib/dados/estudios";

export type Estado = { erro?: string; ok?: string };

async function exigir(permissao: string) {
  const u = await usuarioAtual();
  if (!u || u.trocarSenha) redirect("/login");
  if (!pode(u.acessos, permissao)) return { u, erro: "Seu acesso não permite esta alteração." };
  return { u, erro: null };
}

const texto = (f: FormData, k: string, max = 120) => String(f.get(k) ?? "").trim().slice(0, max);
const inteiro = (f: FormData, k: string) => { const n = Number(f.get(k)); return Number.isFinite(n) && String(f.get(k) ?? "") !== "" ? Math.round(n) : null; };
const fmtH = (h: HorarioDia[]) => h.map((x) => `${NOME_DIA[x.dia].slice(0, 3)} ${x.abertura}–${x.fechamento} (${x.slots})`).join(", ") || "fechado";

// ---------- Estúdio ----------

export async function acaoSalvarEstudio(_: Estado, f: FormData): Promise<Estado> {
  const id = texto(f, "id", 60);
  const estudios = await listarEstudios();
  const atual = estudios.find((e) => e.id === id) ?? null;
  const podeDados = (await exigir("estudios:configurar")).erro === null;
  const { u, erro: semHorario } = await exigir("horarios:configurar");
  const podeHorario = semHorario === null;
  if (!podeDados && !podeHorario) return { erro: "Seu acesso não permite alterar estúdios." };

  const nome = texto(f, "nome", 60);
  const categoria = texto(f, "categoria") as Categoria;
  if (podeDados) {
    if (!nome) return { erro: "Informe o nome do estúdio." };
    if (!NOME_CATEGORIA[categoria]) return { erro: "Escolha a categoria." };
    if (estudios.some((e) => e.id !== id && e.nome.toLowerCase() === nome.toLowerCase())) return { erro: "Já existe um estúdio com esse nome." };
  }
  // Horário semanal: um dia ausente = fechado.
  const horario: HorarioDia[] = [];
  for (const dia of DIAS) {
    if (f.get(`aberto_${dia}`) !== "on") continue;
    const abertura = texto(f, `abertura_${dia}`, 5), fechamento = texto(f, `fechamento_${dia}`, 5), slots = inteiro(f, `slots_${dia}`) ?? 0;
    if (!horaValida(abertura) || !horaValida(fechamento) || fechamento <= abertura) return { erro: `${NOME_DIA[dia]}: o fechamento precisa ser depois da abertura.` };
    if (slots < 1 || slots > 4) return { erro: `${NOME_DIA[dia]}: informe de 1 a 4 slots de 3 h por dia.` };
    horario.push({ dia, abertura, fechamento, slots });
  }
  let excecoes: Excecao[] = [];
  try {
    excecoes = (JSON.parse(String(f.get("excecoes") ?? "[]")) as Excecao[]).map((x) => ({
      data: String(x.data), fechado: !!x.fechado, abertura: String(x.abertura ?? ""), fechamento: String(x.fechamento ?? ""), slots: Number(x.slots) || 0, motivo: String(x.motivo ?? "").slice(0, 120),
    }));
  } catch { return { erro: "Exceções inválidas. Recarregue a página." }; }
  for (const x of excecoes) {
    if (!dataValida(x.data)) return { erro: "Exceção sem data." };
    if (!x.fechado && (!horaValida(x.abertura) || !horaValida(x.fechamento) || x.fechamento <= x.abertura || x.slots < 1)) return { erro: `Exceção de ${x.data.split("-").reverse().join("/")}: informe horário e slots do dia, ou marque como fechado.` };
  }
  if (new Set(excecoes.map((x) => x.data)).size !== excecoes.length) return { erro: "Há duas exceções no mesmo dia." };

  const dados: Record<string, string | number | boolean | string[]> = {};
  const mudancas: string[] = [];
  if (podeDados) {
    const novo = {
      nome, nomeCompleto: texto(f, "nomeCompleto", 120) || nome, categoria, localizacao: texto(f, "localizacao", 160),
      ordem: inteiro(f, "ordem") ?? 99, montagemMin: Math.max(0, Math.min(600, inteiro(f, "montagemMin") ?? 60)), ativo: f.get("ativo") === "on",
    };
    Object.assign(dados, novo);
    if (atual) {
      if (atual.nome !== novo.nome) mudancas.push(`Nome: ${atual.nome} → ${novo.nome}`);
      if (atual.nomeCompleto !== novo.nomeCompleto) mudancas.push(`Nome completo: ${novo.nomeCompleto}`);
      if (atual.categoria !== novo.categoria) mudancas.push(`Categoria: ${NOME_CATEGORIA[novo.categoria]}`);
      if (atual.localizacao !== novo.localizacao) mudancas.push("Localização alterada");
      if (atual.ordem !== novo.ordem) mudancas.push(`Ordem: ${novo.ordem}`);
      if (atual.montagemMin !== novo.montagemMin) mudancas.push(`Montagem: ${atual.montagemMin} → ${novo.montagemMin} min`);
      if (atual.ativo !== novo.ativo) mudancas.push(novo.ativo ? "Estúdio reativado" : "Estúdio desativado");
    }
  }
  if (podeHorario) {
    dados.horario = gravarHorario(horario);
    dados.excecoes = gravarExcecoes(excecoes);
    if (atual && fmtH(atual.horario) !== fmtH(horario)) mudancas.push(`Horário: ${fmtH(horario)}`);
    if (atual && JSON.stringify(atual.excecoes) !== JSON.stringify(excecoes)) mudancas.push(`Exceções: ${excecoes.length} data(s)`);
  }
  if (!atual && !podeDados) return { erro: "Criar estúdio exige a permissão Configurar estúdios." };
  const idFinal = atual ? id : randomUUID();
  try {
    await gravar("estudios", idFinal, dados, u.email, mudancas);
  } catch (e) {
    console.error(e);
    return { erro: "Não foi possível salvar agora. Tente de novo em instantes." };
  }
  revalidatePath("/estudios", "layout");
  if (!atual) redirect(`/estudios/${idFinal}?criado=1`);
  return { ok: mudancas.length ? "Estúdio salvo." : "Nada mudou." };
}

// ---------- Equipe ----------

export async function acaoSalvarProfissional(_: Estado, f: FormData): Promise<Estado> {
  const { u, erro } = await exigir("estudios:configurar");
  if (erro) return { erro };
  const id = texto(f, "id", 60);
  const lista = await listarProfissionais();
  const atual = lista.find((p) => p.id === id) ?? null;
  const nome = texto(f, "nome", 120);
  const email = texto(f, "email", 160).toLowerCase();
  const vinculo = f.get("vinculo") === "freelancer" ? "freelancer" : "colaborador";
  const funcoes = f.getAll("funcoes").map(String).filter((x): x is Funcao => (FUNCOES as readonly string[]).includes(x));
  const ids = new Set((await listarEstudios()).map((e) => e.id));
  const estudios = f.get("todos") === "on" ? ["TODOS"] : f.getAll("estudios").map(String).filter((x) => ids.has(x));
  if (!nome) return { erro: "Informe o nome." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { erro: "E-mail inválido." };
  if (!funcoes.length) return { erro: "Marque pelo menos uma função." };
  if (lista.some((p) => p.id !== id && p.nome.toLowerCase() === nome.toLowerCase())) return { erro: "Já existe alguém da equipe com esse nome." };
  const novo = { nome, email, vinculo, funcoes, estudios, usuario: texto(f, "usuario", 160).toLowerCase(), ativo: f.get("ativo") === "on" };
  const mudancas: string[] = [];
  if (atual) {
    if (atual.nome !== nome) mudancas.push(`Nome: ${atual.nome} → ${nome}`);
    if (atual.email !== email) mudancas.push("E-mail alterado");
    if (atual.vinculo !== vinculo) mudancas.push(`Vínculo: ${vinculo === "freelancer" ? "Freelancer" : "Colaborador"}`);
    if (atual.funcoes.join() !== funcoes.join()) mudancas.push(`Funções: ${funcoes.map((x) => NOME_FUNCAO[x]).join(", ")}`);
    if (atual.estudios.join() !== estudios.join()) mudancas.push(`Estúdios: ${estudios[0] === "TODOS" ? "todos" : estudios.length}`);
    if (atual.usuario !== novo.usuario) mudancas.push(novo.usuario ? `Usuário do hub: ${novo.usuario}` : "Sem usuário do hub");
    if (atual.ativo !== novo.ativo) mudancas.push(novo.ativo ? "Reativado(a)" : "Desativado(a)");
  }
  const idFinal = atual ? id : randomUUID();
  try {
    await gravar("profissionais", idFinal, novo, u.email, mudancas);
  } catch (e) {
    console.error(e);
    return { erro: "Não foi possível salvar agora. Tente de novo em instantes." };
  }
  revalidatePath("/estudios", "layout");
  if (!atual) redirect("/estudios/equipe?salvo=1");
  return { ok: mudancas.length ? "Salvo." : "Nada mudou." };
}

// ---------- Marcas ----------

export async function acaoSalvarMarca(_: Estado, f: FormData): Promise<Estado> {
  const { u, erro } = await exigir("marca:cadastrar");
  if (erro) return { erro };
  const id = texto(f, "id", 60);
  const lista = await listarMarcas();
  const atual = lista.find((m) => m.id === id) ?? null;
  const nome = texto(f, "nome", 120);
  const grupo = texto(f, "grupo", 160);
  if (!nome) return { erro: "Informe o nome da marca." };
  if (grupo && !lerChave(grupo)) return { erro: "Grupo do Cadastro de contas inválido." };
  if (lista.some((m) => m.id !== id && m.nome.toLowerCase() === nome.toLowerCase())) return { erro: "Já existe uma marca com esse nome." };
  const novo: Record<string, string | number | boolean | null> = {
    nome, grupo, accountManager: texto(f, "accountManager", 60), frequenciaSemanal: inteiro(f, "frequenciaSemanal"), duracaoMin: inteiro(f, "duracaoMin"),
    ativo: f.get("ativo") === "on", observacoes: texto(f, "observacoes", 500),
  };
  const mudancas: string[] = [];
  if (atual) {
    if (atual.nome !== nome) mudancas.push(`Nome: ${atual.nome} → ${nome}`);
    if (atual.grupo !== grupo) mudancas.push(grupo ? `Ligada a ${grupo.split(":")[1]} (Cadastro de contas)` : "Sem ligação com o Cadastro de contas");
    if (atual.accountManager !== novo.accountManager) mudancas.push("Account manager alterado");
    if (atual.frequenciaSemanal !== novo.frequenciaSemanal || atual.duracaoMin !== novo.duracaoMin) mudancas.push("Frequência ou duração alterada");
    if (atual.ativo !== novo.ativo) mudancas.push(novo.ativo ? "Reativada" : "Desativada");
    if (atual.observacoes !== novo.observacoes) mudancas.push("Observações alteradas");
  }
  const idFinal = atual ? id : randomUUID();
  try {
    await gravar("marcas", idFinal, novo, u.email, mudancas);
  } catch (e) {
    console.error(e);
    return { erro: "Não foi possível salvar agora. Tente de novo em instantes." };
  }
  revalidatePath("/estudios", "layout");
  if (!atual) redirect("/estudios/marcas?salvo=1");
  return { ok: mudancas.length ? "Marca salva." : "Nada mudou." };
}

// ---------- Feriados ----------

export async function acaoSalvarFeriado(_: Estado, f: FormData): Promise<Estado> {
  const { u, erro } = await exigir("horarios:configurar");
  if (erro) return { erro };
  const data = texto(f, "data", 10);
  const descricao = texto(f, "descricao", 120);
  if (!dataValida(data)) return { erro: "Informe a data." };
  if (!descricao) return { erro: "Informe o nome do feriado." };
  try {
    await gravar("feriados", data, { descricao, ativo: true }, u.email, [`Feriado: ${descricao}`]);
  } catch (e) {
    console.error(e);
    return { erro: "Não foi possível salvar agora." };
  }
  revalidatePath("/estudios/feriados");
  return { ok: `Feriado de ${data.split("-").reverse().join("/")} salvo.` };
}

export async function acaoExcluirFeriado(f: FormData) {
  const { erro } = await exigir("horarios:configurar");
  const data = texto(f, "data", 10);
  if (!erro && dataValida(data)) await apagar("feriados", data);
  revalidatePath("/estudios/feriados");
}
