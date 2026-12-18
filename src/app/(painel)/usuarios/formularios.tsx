"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { acaoCriar, acaoExcluir, acaoRedefinirSenha, acaoSalvar, type EstadoUsuario } from "./acoes";
import { GradePermissoes, Interruptor, MatrizEstudios, type EstudioOpcao } from "./permissoes-ui";

export const campo =
  "w-full rounded-lg border border-borda bg-superficie px-3.5 py-2.5 text-tinta outline-none transition focus:border-online focus:ring-2 focus:ring-online/15 disabled:bg-fundo disabled:text-tinta-2";
export const botao = "rounded-lg bg-livestream px-4 py-2.5 font-semibold text-marca transition hover:bg-livestream-600 disabled:opacity-50";
export const botaoSec = "rounded-lg border border-borda bg-superficie px-4 py-2.5 font-medium text-tinta transition hover:bg-fundo disabled:opacity-50";

export function Rotulo({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-tinta">{texto}</span>
      {children}
    </label>
  );
}

export function Mensagens({ estado }: { estado: { erro?: string; ok?: string; senha?: string } }) {
  if (estado.erro)
    return (
      <p role="alert" className="flex items-center gap-2 rounded-lg bg-critico/8 px-3 py-2 text-sm text-critico">
        <span aria-hidden>⚠</span> {estado.erro}
      </p>
    );
  if (estado.ok && !estado.senha)
    return (
      <p role="status" className="flex items-center gap-2 rounded-lg bg-bom/10 px-3 py-2 text-sm text-bom">
        <span aria-hidden>✓</span> {estado.ok}
      </p>
    );
  return null;
}

/** Mostra a senha provisória uma única vez, com texto pronto para enviar. */
export function CaixaSenha({ email, senha, titulo }: { email: string; senha: string; titulo: string }) {
  const [copiado, setCopiado] = useState(false);
  const url = typeof window !== "undefined" ? window.location.origin : "";
  const texto = `Acesso à Plataforma Vitrine Live\n${url}\nE-mail: ${email}\nSenha provisória: ${senha}\nNo primeiro acesso, o sistema pede para você criar a sua senha.`;
  return (
    <div className="rounded-xl border border-online/30 bg-realce p-4">
      <div className="font-semibold text-online">{titulo}</div>
      <p className="mt-1 text-sm text-tinta-2">
        Copie agora: a senha provisória não aparece de novo. Envie por um canal privado (não em grupo).
      </p>
      <pre className="mt-3 overflow-x-auto rounded-lg bg-superficie p-3 text-sm whitespace-pre-wrap text-tinta">{texto}</pre>
      <button type="button" className={botao + " mt-3"} onClick={() => navigator.clipboard.writeText(texto).then(() => setCopiado(true))}>
        {copiado ? "Copiado ✓" : "Copiar texto"}
      </button>
    </div>
  );
}

export type OpcaoGrupo = { chave: string; nome: string; segmento: "shopping" | "marca"; contas: number };
/** Perfil para a tela: chaves já abertas por estúdio ("*" virou cada estúdio). */
export type PerfilOpcao = { id: string; nome: string; descricao: string; restrito: boolean; chaves: string[] };

export type DadosEditor = {
  id: string; nome: string; email: string; perfil: string; ativo: boolean; feriasAte: string | null;
  grupos: string[] | null; creators: string[] | null; chaves: string[];
};

function Secao({ id, titulo, subtitulo, acao, children }: { id: string; titulo: string; subtitulo?: React.ReactNode; acao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-borda bg-superficie p-5 sm:p-6" aria-labelledby={`t-${id}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`t-${id}`} className="text-lg font-semibold text-online">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 text-sm text-tinta-2">{subtitulo}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

/** Shoppings e marcas que a pessoa enxerga (escopo dos painéis). */
function CamposEscopo({ grupos, marcados, setMarcados, creators, setCreators, restrito }: {
  grupos: OpcaoGrupo[]; marcados: string[]; setMarcados: (v: string[]) => void; creators: string; setCreators: (v: string) => void; restrito: boolean;
}) {
  const [busca, setBusca] = useState("");
  const alternar = (chave: string, v: boolean) => setMarcados(v ? [...marcados, chave] : marcados.filter((x) => x !== chave));
  const f = busca.trim().toLowerCase();
  const secoes = ([["shopping", "Shoppings"], ["marca", "Marcas"]] as const).map(([seg, titulo]) => ({ seg, titulo, itens: grupos.filter((g) => g.segmento === seg && (!f || g.nome.toLowerCase().includes(f))) }));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-tinta-2">
          {restrito ? "Este perfil exige pelo menos um. A pessoa só vê os resultados das contas marcadas." : "Nenhum marcado = vê todos. Marque para restringir."}
          {marcados.length > 0 && <> · <span className="num font-medium text-tinta">{marcados.length}</span> marcado(s)</>}
        </p>
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar shopping ou marca" aria-label="Buscar shopping ou marca" className={campo + " max-w-64 py-2 text-sm"} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {secoes.map(({ seg, titulo, itens }) => {
          const todos = itens.length > 0 && itens.every((g) => marcados.includes(g.chave));
          return (
            <div key={seg} className="rounded-xl border border-borda p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-medium tracking-wider text-tinta-3 uppercase">{titulo}</p>
                {itens.length > 0 && (
                  <button type="button" className="text-xs font-medium text-online hover:underline"
                    onClick={() => setMarcados(todos ? marcados.filter((m) => !itens.some((g) => g.chave === m)) : [...new Set([...marcados, ...itens.map((g) => g.chave)])])}>
                    {todos ? "Desmarcar todos" : "Marcar todos"}
                  </button>
                )}
              </div>
              <div className="max-h-64 space-y-0.5 overflow-y-auto">
                {itens.map((g) => (
                  <label key={g.chave} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm text-tinta hover:bg-fundo">
                    <span className="truncate">{g.nome} <span className="num text-xs text-tinta-3">· {g.contas} conta(s)</span></span>
                    <Interruptor ligado={marcados.includes(g.chave)} rotulo={g.nome} onChange={(v) => alternar(g.chave, v)} />
                  </label>
                ))}
                {!itens.length && <p className="px-2 py-1.5 text-sm text-tinta-3">Nada encontrado.</p>}
              </div>
            </div>
          );
        })}
      </div>
      <Rotulo texto="Creators avulsos (opcional: @ de contas fora dos grupos, separados por vírgula)">
        <textarea name="creators" rows={2} value={creators} onChange={(e) => setCreators(e.target.value)} className={campo} />
      </Rotulo>
    </div>
  );
}

/**
 * Cadastro e edição de usuário: dados, perfil, permissões por área, matriz de estúdios e escopo.
 * Só as diferenças do perfil ficam gravadas no usuário; o servidor confere tudo de novo ao salvar.
 */
export function EditorUsuario({ modo, u, perfis, estudios, grupos, podeMexer, ehVoce = false, amanha }: {
  modo: "novo" | "editar";
  u: DadosEditor;
  perfis: PerfilOpcao[];
  estudios: EstudioOpcao[];
  grupos: OpcaoGrupo[];
  /** Chaves que quem está editando pode mudar. */
  podeMexer: string[];
  ehVoce?: boolean;
  amanha: string;
}) {
  const [estado, acao, enviando] = useActionState<EstadoUsuario, FormData>(modo === "novo" ? acaoCriar : acaoSalvar, {});
  const [nome, setNome] = useState(u.nome);
  const [email, setEmail] = useState(u.email);
  const [perfilId, setPerfilId] = useState(u.perfil);
  const [chaves, setChaves] = useState(() => new Set(u.chaves));
  const [ativo, setAtivo] = useState(u.ativo);
  const [ferias, setFerias] = useState(!!u.feriasAte);
  const [feriasAte, setFeriasAte] = useState(u.feriasAte ?? "");
  const [marcados, setMarcados] = useState<string[]>(u.grupos ?? []);
  const [creators, setCreators] = useState(u.creators?.join(", ") ?? "");

  const atual = JSON.stringify({ nome, email, perfilId, c: [...chaves].sort(), ativo, ferias, feriasAte: ferias ? feriasAte : "", m: [...marcados].sort(), creators });
  const [inicial, setInicial] = useState(atual);
  const sujo = atual !== inicial;
  useEffect(() => { if (estado.ok && !estado.erro) setInicial(atual); }, [estado]); // eslint-disable-line react-hooks/exhaustive-deps
  // Avisa antes de sair com alterações não salvas.
  useEffect(() => {
    if (!sujo) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [sujo]);

  const perfil = perfis.find((p) => p.id === perfilId) ?? perfis[0];
  const base = useMemo(() => new Set(perfil?.chaves ?? []), [perfil]);
  const mexe = useMemo(() => new Set(podeMexer), [podeMexer]);
  const diferencas = useMemo(() => [...new Set([...base, ...chaves])].filter((k) => base.has(k) !== chaves.has(k)).length, [base, chaves]);

  const definir = (ks: string[], v: boolean) => setChaves((s) => { const n = new Set(s); ks.forEach((k) => (v ? n.add(k) : n.delete(k))); return n; });
  function trocarPerfil(id: string) {
    if (diferencas > 0 && !confirm("Trocar o perfil desfaz as permissões diferentes do perfil atual. Continuar?")) return;
    const p = perfis.find((x) => x.id === id);
    setPerfilId(id);
    if (p) setChaves(new Set(p.chaves));
  }

  if (estado.senha && estado.email)
    return (
      <div className="max-w-3xl space-y-4">
        <CaixaSenha email={estado.email} senha={estado.senha} titulo={estado.ok ?? "Usuário criado"} />
        <Link href="/usuarios" className={botaoSec + " inline-block"}>Voltar para a lista</Link>
      </div>
    );

  const navegar = [["dados", "Dados"], ["perfil", "Perfil"], ["permissoes", "Permissões"], ["estudios", "Estúdios"], ["escopo", "O que vê"]] as const;
  return (
    <form action={acao} className="space-y-5 pb-24">
      <input type="hidden" name="id" value={u.id} />
      <input type="hidden" name="perfil" value={perfilId} />
      <input type="hidden" name="chaves" value={JSON.stringify([...chaves])} />
      {ativo && <input type="hidden" name="ativo" value="on" />}
      {ferias && <input type="hidden" name="ferias" value="on" />}
      {marcados.map((g) => <input key={g} type="hidden" name="grupos" value={g} />)}

      <nav aria-label="Seções" className="flex flex-wrap gap-1.5">
        {navegar.map(([id, t]) => <a key={id} href={`#${id}`} className="rounded-full border border-borda bg-superficie px-3 py-1 text-xs font-medium text-tinta-2 transition hover:border-online hover:text-online">{t}</a>)}
      </nav>

      <Secao id="dados" titulo="Dados e situação" subtitulo="Identidade e acesso à plataforma.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Rotulo texto="Nome"><input name="nome" required value={nome} onChange={(e) => setNome(e.target.value)} autoFocus={modo === "novo"} className={campo} /></Rotulo>
          {modo === "novo"
            ? <Rotulo texto="E-mail"><input name="email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} className={campo} /></Rotulo>
            : <Rotulo texto="E-mail (não muda)"><input value={u.email} disabled className={campo} /></Rotulo>}
        </div>
        {modo === "editar" && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-borda px-4 py-3">
              <span>
                <span className="block font-medium text-tinta">{ativo ? "Acesso ativo" : "Acesso bloqueado"}</span>
                <span className="block text-xs text-tinta-3">{ehVoce ? "Você não pode bloquear a própria conta." : ativo ? "Entra conforme as permissões." : "Não consegue entrar; nada do cadastro é apagado."}</span>
              </span>
              <Interruptor ligado={ativo} rotulo="Acesso ativo" desabilitado={ehVoce} onChange={setAtivo} />
            </div>
            {!ehVoce && (
              <div className={"rounded-xl border px-4 py-3 transition " + (ferias ? "border-online bg-realce" : "border-borda")}>
                <div className="flex items-center justify-between gap-3">
                  <span>
                    <span className="block font-medium text-tinta">Modo férias</span>
                    <span className="block text-xs text-tinta-3">O login fica pausado e volta sozinho no dia do retorno.</span>
                  </span>
                  <Interruptor ligado={ferias} rotulo="Modo férias" onChange={setFerias} />
                </div>
                {ferias && (
                  <label className="mt-3 block max-w-56">
                    <span className="mb-1.5 block text-sm font-medium text-tinta">Dia do retorno</span>
                    <input type="date" name="feriasAte" required min={amanha} value={feriasAte} onChange={(e) => setFeriasAte(e.target.value)} className={campo} />
                  </label>
                )}
              </div>
            )}
          </div>
        )}
      </Secao>

      <Secao id="perfil" titulo="Perfil de acesso" subtitulo="O perfil define o ponto de partida. Mudar o perfil muda o acesso de todos os usuários dele."
        acao={diferencas > 0 && (
          <button type="button" onClick={() => setChaves(new Set(base))} className={botaoSec + " py-2 text-sm"}>Restaurar o perfil ({diferencas})</button>
        )}>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {perfis.map((p) => (
            <label key={p.id} className={"flex cursor-pointer gap-3 rounded-xl border p-3 transition " + (perfilId === p.id ? "border-online bg-realce" : "border-borda hover:bg-fundo")}>
              <input type="radio" name="perfil-escolha" checked={perfilId === p.id} onChange={() => trocarPerfil(p.id)} className="mt-1 accent-[#2b2f77]" />
              <span className="min-w-0">
                <span className="block font-medium text-tinta">{p.nome}</span>
                <span className="block text-xs leading-snug text-tinta-2">{p.descricao}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-3 text-sm text-tinta-2">
          {diferencas === 0 ? <>Igual ao perfil <strong className="text-tinta">{perfil?.nome}</strong>.</> : <><strong className="num text-tinta">{diferencas}</strong> permissão(ões) diferente(s) do perfil {perfil?.nome}, marcadas abaixo.</>}
        </p>
      </Secao>

      <Secao id="permissoes" titulo="Permissões" subtitulo="O que a pessoa pode fazer em cada área. Você só muda o que você mesmo tem.">
        <GradePermissoes valor={chaves} definir={definir} base={base} podeMexer={(k) => mexe.has(k)} />
      </Secao>

      <Secao id="estudios" titulo="Estúdios" subtitulo="Em quais estúdios a pessoa pode cadastrar, mudar e cancelar lives e preencher o pós-live. Vale junto com a permissão geral.">
        <MatrizEstudios estudios={estudios} valor={chaves} definir={definir} base={base} podeMexer={(k) => mexe.has(k)} />
      </Secao>

      <Secao id="escopo" titulo="O que vê nos painéis" subtitulo="Shoppings e marcas cujos resultados a pessoa enxerga.">
        <CamposEscopo grupos={grupos} marcados={marcados} setMarcados={setMarcados} creators={creators} setCreators={setCreators} restrito={!!perfil?.restrito} />
      </Secao>

      <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-borda bg-superficie/95 px-4 py-3 shadow-lg backdrop-blur">
        <div className="min-w-0 flex-1 text-sm">
          {estado.erro || (estado.ok && !sujo) ? <Mensagens estado={estado} /> : <span className={sujo ? "font-medium text-[#8a6200] dark:text-amarelo-friend" : "text-tinta-3"}>{sujo ? "Alterações não salvas" : "Nenhuma alteração pendente"}</span>}
        </div>
        <div className="flex gap-2">
          {modo === "editar" && <button type="button" disabled={!sujo || enviando} onClick={() => location.reload()} className={botaoSec}>Descartar</button>}
          {modo === "novo" && <Link href="/usuarios" className={botaoSec}>Cancelar</Link>}
          <button type="submit" disabled={enviando || (modo === "editar" && !sujo)} className={botao}>
            {enviando ? "Salvando..." : modo === "novo" ? "Criar usuário" : "Salvar alterações"}
          </button>
        </div>
      </div>
    </form>
  );
}

export function FormRedefinirSenha({ id }: { id: string }) {
  const [estado, acao, enviando] = useActionState<EstadoUsuario, FormData>(acaoRedefinirSenha, {});
  if (estado.senha && estado.email) return <CaixaSenha email={estado.email} senha={estado.senha} titulo="Nova senha provisória" />;
  return (
    <form action={acao} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-tinta-2">Gera uma senha provisória nova. A pessoa precisa trocá-la no próximo acesso.</p>
      <Mensagens estado={estado} />
      <button type="submit" disabled={enviando} className={botaoSec}>{enviando ? "Gerando..." : "Redefinir senha"}</button>
    </form>
  );
}

export function BotaoExcluir({ id, nome }: { id: string; nome: string }) {
  return (
    <form
      action={acaoExcluir}
      onSubmit={(e) => {
        if (!confirm(`Excluir o acesso de ${nome}? Isso não pode ser desfeito (para só bloquear, desligue "Acesso ativo").`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="rounded-lg border border-critico/40 bg-superficie px-4 py-2.5 font-medium text-critico transition hover:bg-critico/5">
        Excluir usuário
      </button>
    </form>
  );
}
