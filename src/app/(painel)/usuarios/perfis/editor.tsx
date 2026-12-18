"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { botao, botaoSec, campo, Mensagens, Rotulo } from "../formularios";
import { GradePermissoes, Interruptor, MatrizEstudios, type EstudioOpcao } from "../permissoes-ui";
import { acaoExcluirPerfil, acaoSalvarPerfil, type EstadoPerfil } from "./acoes";

export type DadosPerfilTela = { id: string; nome: string; descricao: string; restrito: boolean; chaves: string[]; padrao: boolean };

/** Editor de perfil: as mesmas permissões e matriz do usuário; aqui o “Todos os estúdios” vale também para os criados depois. */
export function EditorPerfil({ p, estudios, podeMexer, usuarios }: { p: DadosPerfilTela; estudios: EstudioOpcao[]; podeMexer: string[]; usuarios: number }) {
  const [estado, acao, enviando] = useActionState<EstadoPerfil, FormData>(acaoSalvarPerfil, {});
  const [nome, setNome] = useState(p.nome);
  const [descricao, setDescricao] = useState(p.descricao);
  const [restrito, setRestrito] = useState(p.restrito);
  const [chaves, setChaves] = useState(() => new Set(p.chaves));
  const atual = JSON.stringify({ nome, descricao, restrito, c: [...chaves].sort() });
  const [inicial, setInicial] = useState(atual);
  const sujo = atual !== inicial;
  useEffect(() => { if (estado.ok && !estado.erro) setInicial(atual); }, [estado]); // eslint-disable-line react-hooks/exhaustive-deps
  const mexe = useMemo(() => new Set(podeMexer), [podeMexer]);
  const definir = (ks: string[], v: boolean) => setChaves((s) => { const n = new Set(s); ks.forEach((k) => (v ? n.add(k) : n.delete(k))); return n; });

  return (
    <div className="space-y-5 pb-24">
      <form id="form-perfil" action={acao} className="space-y-5">
        <input type="hidden" name="id" value={p.id} />
        <input type="hidden" name="chaves" value={JSON.stringify([...chaves])} />
        {restrito && <input type="hidden" name="restrito" value="on" />}
        <section className="rounded-2xl border border-borda bg-superficie p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold text-online">Dados do perfil</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Rotulo texto="Nome"><input name="nome" required maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} className={campo} /></Rotulo>
            <Rotulo texto="Descrição (aparece na escolha do perfil)"><input name="descricao" maxLength={200} value={descricao} onChange={(e) => setDescricao(e.target.value)} className={campo} /></Rotulo>
          </div>
          <div className="mt-4 flex max-w-xl items-center justify-between gap-3 rounded-xl border border-borda px-4 py-3">
            <span>
              <span className="block font-medium text-tinta">Exige shoppings e marcas</span>
              <span className="block text-xs text-tinta-3">Para clientes: a pessoa só vê as contas marcadas no cadastro dela e nunca “tudo”.</span>
            </span>
            <Interruptor ligado={restrito} rotulo="Exige shoppings e marcas" onChange={setRestrito} />
          </div>
        </section>
        <section className="rounded-2xl border border-borda bg-superficie p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-online">Permissões</h2>
          <p className="mb-4 text-sm text-tinta-2">Valem para todos os usuários deste perfil (cada usuário pode ter ajustes só dele).</p>
          <GradePermissoes valor={chaves} definir={definir} podeMexer={(k) => mexe.has(k)} />
        </section>
        <section className="rounded-2xl border border-borda bg-superficie p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-online">Estúdios</h2>
          <p className="mb-4 text-sm text-tinta-2">A linha “Todos os estúdios” vale também para estúdios cadastrados depois. Para um perfil só de alguns estúdios, marque as linhas deles.</p>
          <MatrizEstudios estudios={estudios} valor={chaves} definir={definir} podeMexer={(k) => mexe.has(k)} todos />
        </section>
      </form>

      {p.id && !p.padrao && (
        <section className="rounded-2xl border border-borda bg-superficie p-5 sm:p-6">
          <h2 className="mb-2 text-lg font-semibold text-online">Excluir perfil</h2>
          {usuarios > 0
            ? <p className="text-sm text-tinta-2">{usuarios} usuário(s) usam este perfil. Mude o perfil deles antes de excluir.</p>
            : (
              <form action={acaoExcluirPerfil} onSubmit={(e) => { if (!confirm(`Excluir o perfil ${p.nome}?`)) e.preventDefault(); }}>
                <input type="hidden" name="id" value={p.id} />
                <button type="submit" className="rounded-lg border border-critico/40 bg-superficie px-4 py-2.5 font-medium text-critico transition hover:bg-critico/5">Excluir perfil</button>
              </form>
            )}
        </section>
      )}

      <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-borda bg-superficie/95 px-4 py-3 shadow-lg backdrop-blur">
        <div className="min-w-0 flex-1 text-sm">
          {estado.erro || (estado.ok && !sujo) ? <Mensagens estado={estado} />
            : <span className={sujo ? "font-medium text-[#8a6200] dark:text-amarelo-friend" : "text-tinta-3"}>{sujo ? `Alterações não salvas${usuarios ? ` · valem para ${usuarios} usuário(s)` : ""}` : "Nenhuma alteração pendente"}</span>}
        </div>
        <div className="flex gap-2">
          <Link href="/usuarios/perfis" className={botaoSec}>Voltar</Link>
          <button type="submit" form="form-perfil" disabled={enviando || (!!p.id && !sujo)} className={botao}>{enviando ? "Salvando..." : p.id ? "Salvar perfil" : "Criar perfil"}</button>
        </div>
      </div>
    </div>
  );
}
