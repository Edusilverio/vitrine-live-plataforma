import "server-only";
import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { pode, type Acessos, type Perfil } from "./papeis";
import { limparChaves, linhaHistorico, listarPerfis, lerHistorico, type Historico } from "./perfis";
import * as fs from "@/lib/gcp/firestore";
import { hojeSP } from "@/lib/periodo";

export type Usuario = {
  id: string;
  email: string;
  nome: string;
  /** Perfil de acesso (id) e o nome dele. */
  perfil: string;
  perfilNome: string;
  /** O perfil exige shoppings/marcas no cadastro (clientes): sem nada marcado, não vê nada. */
  restrito: boolean;
  /** Permissões: as do perfil (base) + extras − retirados. Conferir com pode(u.acessos, ...). */
  acessos: Acessos;
  /** Creators que o usuário enxerga. null = todos (equipe interna). Usado pelos clientes. */
  creators: string[] | null;
  /** Shoppings/marcas que vê ("shopping:Shopping Horizonte", "marca:Aurora Cosméticos"). null = todos. Soma com creators. */
  grupos: string[] | null;
  /** Vê valores em R$ (permissão "valores:ver"). Se não, o servidor apaga esses campos antes de montar a página. */
  verValores: boolean;
  /** Vê a página Lojas (permissão "lojas:ver"). */
  verLojas: boolean;
  /** Conta de emergência definida nas variáveis de ambiente (não fica no banco e não é editável pela tela). */
  doAmbiente: boolean;
  /** Senha provisória: precisa trocar antes de usar o painel. */
  trocarSenha: boolean;
  /** Quando a conta foi criada (ms). null = conta de emergência. Marca o início dos alertas de atraso da pessoa. */
  contaCriadaEm: number | null;
};

export type UsuarioCadastro = Usuario & {
  ativo: boolean;
  criadoEm: Date | null;
  criadoPor: string | null;
  ultimoAcesso: Date | null;
  /** Modo férias: login pausado até esta data (AAAA-MM-DD, fuso de SP). Volta sozinho no dia. */
  feriasAte: string | null;
  historico: Historico[];
};

/** Em férias hoje? A partir do dia do retorno, o acesso volta automaticamente. */
export function emFerias(feriasAte: string | null): boolean {
  return !!feriasAte && hojeSP() < feriasAte;
}

// Usuários ficam no Firestore (coleção "usuarios", id = e-mail em minúsculas).
// O administrador das variáveis de ambiente continua existindo como acesso de emergência.
const COLECAO = "usuarios";
const ID_AMBIENTE = "admin";
const CUSTO_BCRYPT = 12;

function adminAmbiente(): (Usuario & { senhaHash: string }) | null {
  const email = process.env.VL_ADMIN_EMAIL?.trim().toLowerCase();
  const hashB64 = process.env.VL_ADMIN_SENHA_HASH?.trim();
  if (!email || !hashB64) return null;
  return {
    id: ID_AMBIENTE,
    email,
    nome: process.env.VL_ADMIN_NOME?.trim() || email,
    perfil: "root",
    perfilNome: "Root",
    restrito: false,
    acessos: { root: true, base: [], extras: [], retirados: [] },
    creators: null,
    grupos: null,
    verValores: true,
    verLojas: true,
    doAmbiente: true,
    trocarSenha: false,
    contaCriadaEm: null,
    senhaHash: Buffer.from(hashB64, "base64").toString("utf8"),
  };
}

export const emailAdminAmbiente = () => adminAmbiente()?.email ?? null;

// Cadastros de antes dos perfis (até 15/12/2026) tinham "papel" e as caixas verValores/verLojas:
// viram o perfil de mesmo nome e as diferenças viram extras/retirados (sem regravar nada).
const PAPEL_ANTIGO: Record<string, string> = { admin: "admin", gestor: "gestor", operacao: "operacao", cliente: "cliente" };

function deDoc(d: fs.Documento & { _id: string }, perfis: Perfil[]): UsuarioCadastro & { senhaHash: string } {
  const creators = d.creators;
  const grupos = d.grupos;
  const novo = typeof d.perfil === "string";
  const idPerfil = novo ? String(d.perfil) : PAPEL_ANTIGO[String(d.papel)] ?? "operacao";
  const perfil = perfis.find((p) => p.id === idPerfil);
  const extras = Array.isArray(d.extras) ? limparChaves(d.extras) : [];
  const retirados = Array.isArray(d.retirados) ? limparChaves(d.retirados) : [];
  if (!novo) {
    if (d.verValores === false) retirados.push("valores:ver");
    if (d.verLojas === false && perfil?.chaves.includes("lojas:ver")) retirados.push("lojas:ver");
    if (d.verLojas === true && perfil && !perfil.chaves.includes("lojas:ver")) extras.push("lojas:ver");
  }
  const acessos: Acessos = { root: false, base: perfil?.chaves ?? [], extras, retirados };
  return {
    id: d._id,
    email: String(d.email ?? d._id),
    nome: String(d.nome ?? d._id),
    perfil: idPerfil,
    perfilNome: perfil?.nome ?? "Perfil removido",
    restrito: perfil?.restrito ?? true,
    acessos,
    creators: Array.isArray(creators) && creators.length ? creators : null,
    grupos: Array.isArray(grupos) && grupos.length ? grupos : null,
    verValores: pode(acessos, "valores:ver"),
    verLojas: pode(acessos, "lojas:ver"),
    doAmbiente: false,
    trocarSenha: d.trocarSenha === true,
    contaCriadaEm: d.criadoEm instanceof Date ? d.criadoEm.getTime() : null,
    ativo: d.ativo !== false,
    criadoEm: d.criadoEm instanceof Date ? d.criadoEm : null,
    criadoPor: typeof d.criadoPor === "string" ? d.criadoPor : null,
    ultimoAcesso: d.ultimoAcesso instanceof Date ? d.ultimoAcesso : null,
    feriasAte: typeof d.feriasAte === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.feriasAte) ? d.feriasAte : null,
    historico: lerHistorico(d.historico),
    senhaHash: String(d.senhaHash ?? ""),
  };
}

function semSenha<T extends { senhaHash: string }>(u: T): Omit<T, "senhaHash"> {
  const { senhaHash: _omitido, ...resto } = u;
  return resto;
}

function paraUsuario(u: UsuarioCadastro): Usuario {
  return {
    id: u.id, email: u.email, nome: u.nome, perfil: u.perfil, perfilNome: u.perfilNome, restrito: u.restrito, acessos: u.acessos,
    creators: u.creators, grupos: u.grupos, verValores: u.verValores, verLojas: u.verLojas, doAmbiente: u.doAmbiente, trocarSenha: u.trocarSenha,
    contaCriadaEm: u.contaCriadaEm,
  };
}

// Cache curto por instância: evita ler o Firestore a cada página. Alterações feitas
// nesta instância limpam o cache na hora; em outras instâncias valem em até 1 minuto.
const CACHE_MS = 60_000;
// No globalThis: o Next empacota este módulo uma vez por rota, e um Map de módulo virava um cache por página
// (a troca de senha limpava o cache da /conta, mas o painel seguia com o usuário antigo: loop de 10/12/2026).
const g = globalThis as typeof globalThis & { __vlCacheUsuarios?: Map<string, { expira: number; valor: Promise<Usuario | null> }> };
const cache = (g.__vlCacheUsuarios ??= new Map());
export function esquecerUsuario(id: string) {
  cache.delete(id);
}

// Hash de uma senha qualquer, para que e-mail inexistente custe o mesmo tempo que senha errada.
let hashFalso: string | null = null;
function hashParaComparacaoVazia(): string {
  hashFalso ??= bcrypt.hashSync(crypto.randomUUID(), CUSTO_BCRYPT);
  return hashFalso;
}

/** Usuário, ou { feriasAte } se a senha está certa mas o acesso está em modo férias, ou null. */
export async function verificarCredenciais(email: string, senha: string): Promise<Usuario | { feriasAte: string } | null> {
  const alvo = email.trim().toLowerCase();
  const amb = adminAmbiente();
  if (amb && amb.email === alvo) {
    return (await bcrypt.compare(senha, amb.senhaHash)) ? semSenha(amb) : null;
  }
  const doc = alvo ? await fs.obter(COLECAO, alvo) : null;
  const u = doc ? deDoc(doc, await listarPerfis()) : null;
  const ok = await bcrypt.compare(senha, u?.senhaHash || hashParaComparacaoVazia());
  if (!u || !ok || !u.ativo) return null;
  if (emFerias(u.feriasAte)) return { feriasAte: u.feriasAte! };
  esquecerUsuario(u.id);
  fs.atualizar(COLECAO, u.id, { ultimoAcesso: new Date() }).catch(() => {});
  return paraUsuario(u);
}

/** Usuário ativo pelo id da sessão (null se removido ou desativado). */
export function buscarUsuario(id: string): Promise<Usuario | null> {
  if (id === ID_AMBIENTE) {
    const amb = adminAmbiente();
    return Promise.resolve(amb ? semSenha(amb) : null);
  }
  const agora = Date.now();
  const hit = cache.get(id);
  if (hit && hit.expira > agora) return hit.valor;
  const valor = Promise.all([fs.obter(COLECAO, id), listarPerfis()]).then(([d, perfis]) => {
    if (!d) return null;
    const u = deDoc(d, perfis);
    return u.ativo && !emFerias(u.feriasAte) ? paraUsuario(u) : null;
  });
  cache.set(id, { expira: agora + CACHE_MS, valor });
  valor.catch(() => cache.delete(id));
  return valor;
}

// ---------- Gestão (só para quem tem "usuarios:gerenciar"; checado nas ações) ----------

export async function listarUsuarios(): Promise<UsuarioCadastro[]> {
  const docs = await fs.listar(COLECAO);
  const perfis = await listarPerfis();
  const lista: UsuarioCadastro[] = docs.map((d) => semSenha(deDoc(d, perfis)));
  const amb = adminAmbiente();
  if (amb) lista.unshift({ ...semSenha(amb), ativo: true, criadoEm: null, criadoPor: null, ultimoAcesso: null, feriasAte: null, historico: [] });
  return lista.sort((a, b) => Number(b.doAmbiente) - Number(a.doAmbiente) || a.nome.localeCompare(b.nome, "pt-BR"));
}

export async function obterCadastro(id: string): Promise<UsuarioCadastro | null> {
  const [d, perfis] = await Promise.all([fs.obter(COLECAO, id), listarPerfis()]);
  return d ? semSenha(deDoc(d, perfis)) : null;
}

/** Senha provisória legível (sem 0/O, 1/l/I), 12 caracteres. */
export function gerarSenhaProvisoria(): string {
  const alfabeto = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 12; i++) s += alfabeto[randomInt(alfabeto.length)];
  return s.slice(0, 4) + "-" + s.slice(4, 8) + "-" + s.slice(8);
}

export function senhaFraca(senha: string): string | null {
  if (senha.length < 10) return "A senha precisa ter pelo menos 10 caracteres.";
  if (!/[a-zA-Z]/.test(senha) || !/[0-9]/.test(senha)) return "Use letras e números.";
  return null;
}

/** Perfil, diferenças do perfil e o que a pessoa enxerga (shoppings/marcas e creators avulsos). */
export type Acesso = { perfil: Perfil; extras: string[]; retirados: string[]; creators: string[] | null; grupos: string[] | null };

function camposAcesso(a: Acesso): fs.Documento {
  const acessos: Acessos = { root: false, base: a.perfil.chaves, extras: a.extras, retirados: a.retirados };
  const tem = (p: string) => pode(acessos, p);
  // Campos antigos ("papel", verValores, verLojas) continuam gravados: a versão anterior lê o mesmo banco.
  const papel = PAPEL_ANTIGO[a.perfil.id] ?? (a.perfil.restrito ? "cliente" : tem("usuarios:gerenciar") ? "admin" : tem("contas:editar") ? "gestor" : "operacao");
  return {
    perfil: a.perfil.id, extras: limparChaves(a.extras), retirados: limparChaves(a.retirados),
    creators: a.creators ?? [], grupos: a.grupos ?? [], papel, verValores: tem("valores:ver"), verLojas: tem("lojas:ver"),
  };
}

export async function criarUsuario(
  dados: { email: string; nome: string } & Acesso,
  por: string,
): Promise<{ senhaProvisoria: string }> {
  const senhaProvisoria = gerarSenhaProvisoria();
  await fs.criar(COLECAO, dados.email, {
    email: dados.email,
    nome: dados.nome,
    ...camposAcesso(dados),
    ativo: true,
    trocarSenha: true,
    senhaHash: await bcrypt.hash(senhaProvisoria, CUSTO_BCRYPT),
    criadoEm: new Date(),
    criadoPor: por,
    atualizadoEm: new Date(),
    atualizadoPor: por,
    historico: linhaHistorico(undefined, por, [`Usuário criado com o perfil ${dados.perfil.nome}`]),
  });
  return { senhaProvisoria };
}

export async function atualizarUsuario(
  id: string,
  dados: { nome: string; ativo: boolean; feriasAte: string | null } & Acesso,
  por: string,
  mudancas: string[],
) {
  const atual = await fs.obter(COLECAO, id);
  await fs.atualizar(COLECAO, id, {
    feriasAte: dados.feriasAte,
    nome: dados.nome,
    ativo: dados.ativo,
    ...camposAcesso(dados),
    atualizadoEm: new Date(),
    atualizadoPor: por,
    historico: linhaHistorico(atual?.historico, por, mudancas),
  });
  esquecerUsuario(id);
}

/** Quantos usuários usam cada perfil (para a aba Perfis e para não excluir perfil em uso). */
export async function contarPorPerfil(): Promise<Record<string, number>> {
  const n: Record<string, number> = {};
  for (const u of await listarUsuarios()) if (!u.doAmbiente) n[u.perfil] = (n[u.perfil] ?? 0) + 1;
  return n;
}

export async function redefinirSenha(id: string, por: string): Promise<{ senhaProvisoria: string }> {
  const senhaProvisoria = gerarSenhaProvisoria();
  await fs.atualizar(COLECAO, id, {
    senhaHash: await bcrypt.hash(senhaProvisoria, CUSTO_BCRYPT),
    trocarSenha: true,
    atualizadoEm: new Date(),
    atualizadoPor: por,
  });
  esquecerUsuario(id);
  return { senhaProvisoria };
}

export async function excluirUsuario(id: string) {
  await fs.excluir(COLECAO, id);
  esquecerUsuario(id);
}

/** O próprio usuário troca a senha (confere a atual). Retorna mensagem de erro ou null. */
export async function trocarPropriaSenha(id: string, atual: string, nova: string): Promise<string | null> {
  const d = await fs.obter(COLECAO, id);
  if (!d) return "Usuário não encontrado.";
  const u = deDoc(d, await listarPerfis());
  if (!(await bcrypt.compare(atual, u.senhaHash))) return "Senha atual incorreta.";
  if (await bcrypt.compare(nova, u.senhaHash)) return "A nova senha precisa ser diferente da atual.";
  await fs.atualizar(COLECAO, id, {
    senhaHash: await bcrypt.hash(nova, CUSTO_BCRYPT),
    trocarSenha: false,
    atualizadoEm: new Date(),
    atualizadoPor: id,
  });
  esquecerUsuario(id);
  return null;
}

/**
 * Login pelo Google (e-mail já verificado pelo Google e do domínio da empresa).
 * Precisa estar cadastrado e ativo; respeita o modo férias. Quem ainda tinha senha provisória
 * passa a entrar pelo Google: a provisória é invalidada e a troca obrigatória deixa de valer.
 */
export async function entrarComGoogle(email: string): Promise<Usuario | { feriasAte: string } | null> {
  const alvo = email.trim().toLowerCase();
  const amb = adminAmbiente();
  if (amb && amb.email === alvo) return semSenha(amb);
  const doc = await fs.obter(COLECAO, alvo);
  if (!doc) return null;
  const u = deDoc(doc, await listarPerfis());
  if (!u.ativo) return null;
  if (emFerias(u.feriasAte)) return { feriasAte: u.feriasAte! };
  const mudancas: fs.Documento = { ultimoAcesso: new Date() };
  if (u.trocarSenha) {
    mudancas.trocarSenha = false;
    mudancas.senhaHash = await bcrypt.hash(crypto.randomUUID(), CUSTO_BCRYPT);
  }
  await fs.atualizar(COLECAO, u.id, mudancas);
  esquecerUsuario(u.id);
  return paraUsuario({ ...u, trocarSenha: false });
}
