"use client";

import { useActionState, useEffect, useState } from "react";
import { botao, botaoSec, campo, Mensagens, Rotulo } from "../../usuarios/formularios";
import { Bloco } from "../../estudios/editores";
import { acaoAlterarComentario, acaoComentar, acaoSalvarFeedback, acaoSalvarOcorrencia, type Estado } from "./acoes";

// Listas repetidas aqui (o arquivo de dados é só do servidor).
const AVALIACOES = ["Ótima", "Boa", "Regular", "Ruim"];
const NOTAS: [string, string, string[]][] = [["avaliacaoGeral", "Avaliação geral", AVALIACOES], ["avaliacaoHost", "Avaliação do live seller", AVALIACOES], ["qualidadeTecnica", "Qualidade técnica", AVALIACOES], ["engajamento", "Engajamento", ["Alto", "Médio", "Baixo"]]];
const TEXTOS: [string, string][][] = [
  [["produtosDestaque", "Produtos de destaque"], ["ofertasDestaque", "Ofertas de destaque"], ["duvidasConsumidores", "Dúvidas dos consumidores"]],
  [["pontosPositivos", "Pontos positivos"], ["oportunidadesMelhoria", "Oportunidades de melhoria"], ["pendencias", "Pendências para a próxima live"]],
];
const IMPACTOS = ["Sem impacto na transmissão", "Comprometimento da qualidade", "Atraso no início", "Interrupção da live", "Encerramento antecipado", "Impossibilidade de realização"];
const SITUACOES = ["Resolvido", "Parcialmente resolvido", "Pendente"];
const peq = campo.replace("w-full ", "") + " py-2 text-sm";

function Escolha({ nome, rotulo, opcoes, valor }: { nome: string; rotulo: string; opcoes: string[]; valor: string }) {
  return (
    <Rotulo texto={rotulo}>
      <select name={nome} defaultValue={valor} className={campo}>
        <option value="">Escolha…</option>
        {opcoes.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </Rotulo>
  );
}

// ---------- Feedback ----------

export type EquipeCampo = { campo: string; nome: string; valor: string; sugestoes: string[] };

export function FormFeedback({ liveId, versao, status, v, equipe, pode, previsto }: {
  liveId: string; versao: string; status: "" | "Rascunho" | "Concluído"; v: Record<string, string>; equipe: EquipeCampo[]; pode: boolean; previsto: { inicio: string; fim: string };
}) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoSalvarFeedback, {});
  const concluido = status === "Concluído";
  return (
    <form action={enviar} className="space-y-5">
      <input type="hidden" name="liveId" value={liveId} />
      <input type="hidden" name="versao" value={versao} />
      <fieldset disabled={!pode} className="space-y-5">
        <Bloco titulo="Execução" subtitulo={`Previsto: ${previsto.inicio}–${previsto.fim}. Informe o que aconteceu de fato.`}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Rotulo texto="Início real"><input name="inicioReal" defaultValue={v.inicioReal || previsto.inicio} inputMode="numeric" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" className={campo} /></Rotulo>
            <Rotulo texto="Término real"><input name="fimReal" defaultValue={v.fimReal || previsto.fim} inputMode="numeric" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" className={campo} /></Rotulo>
          </div>
          <h3 className="mt-5 mb-2 text-sm font-semibold text-tinta">Equipe que trabalhou</h3>
          <p className="mb-3 text-xs text-tinta-3">Já vem com a equipe planejada. Troque o nome se outra pessoa trabalhou, ou escreva “Não se aplica”.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {equipe.map((e) => (
              <Rotulo key={e.campo} texto={e.nome}>
                <input name={e.campo} defaultValue={e.valor} list={`l-${e.campo}`} maxLength={150} className={campo} />
                <datalist id={`l-${e.campo}`}>{[...e.sugestoes, "Não se aplica"].map((s) => <option key={s} value={s} />)}</datalist>
              </Rotulo>
            ))}
          </div>
        </Bloco>
        <Bloco titulo="Qualidade">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {NOTAS.map(([k, n, o]) => <Escolha key={k} nome={k} rotulo={n} opcoes={o} valor={v[k] ?? ""} />)}
          </div>
        </Bloco>
        {[["Aprendizados comerciais", TEXTOS[0]], ["Melhoria contínua", TEXTOS[1]]].map(([titulo, cs]) => (
          <Bloco key={titulo as string} titulo={titulo as string}>
            <div className="grid gap-4 lg:grid-cols-3">
              {(cs as [string, string][]).map(([k, n]) => <Rotulo key={k} texto={n}><textarea name={k} defaultValue={v[k] ?? ""} rows={3} maxLength={3000} className={campo} /></Rotulo>)}
            </div>
          </Bloco>
        ))}
      </fieldset>
      {pode && (
        <div className="flex flex-wrap items-center gap-3">
          {!concluido && <button type="submit" name="status" value="Rascunho" disabled={enviando} className={botaoSec}>Salvar rascunho</button>}
          <button type="submit" name="status" value="Concluído" disabled={enviando} className={botao}>{enviando ? "Salvando..." : concluido ? "Salvar alterações" : "Concluir feedback"}</button>
          <Mensagens estado={estado} />
        </div>
      )}
    </form>
  );
}

// ---------- Ocorrência ----------

export type OcorrenciaTela = {
  id: string; versao: string; categoria: string; tipo: string; impacto: string; minutosPerdidos: number; descricao: string; acaoRealizada: string;
  situacao: string; acaoPendente: string; responsavel: string; prazo: string;
};
const VAZIA: OcorrenciaTela = { id: "", versao: "", categoria: "", tipo: "", impacto: "", minutosPerdidos: 0, descricao: "", acaoRealizada: "", situacao: "", acaoPendente: "", responsavel: "", prazo: "" };

export function FormOcorrencia({ liveId, oc = VAZIA, tipos, usuarios, pode, aoSalvar }: {
  liveId: string; oc?: OcorrenciaTela; tipos: Record<string, string[]>; usuarios: { email: string; nome: string }[]; pode: boolean; aoSalvar?: () => void;
}) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoSalvarOcorrencia, {});
  const [cat, setCat] = useState(oc.categoria);
  const [sit, setSit] = useState(oc.situacao);
  useEffect(() => { if (estado.ok && aoSalvar) aoSalvar(); }, [estado, aoSalvar]);
  const listaTipos = [...new Set([...(tipos[cat] ?? []), ...(cat === oc.categoria && oc.tipo ? [oc.tipo] : [])])];
  return (
    <form action={enviar} className="space-y-4">
      <input type="hidden" name="liveId" value={liveId} />
      <input type="hidden" name="id" value={oc.id} />
      <input type="hidden" name="versao" value={oc.versao} />
      <fieldset disabled={!pode} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Rotulo texto="Categoria">
            <select name="categoria" value={cat} onChange={(e) => setCat(e.target.value)} className={campo} required>
              <option value="">Escolha…</option>
              {Object.keys(tipos).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Rotulo>
          <Rotulo texto="Tipo">
            <select name="tipo" key={cat} defaultValue={cat === oc.categoria ? oc.tipo : ""} className={campo} required>
              <option value="">Escolha…</option>
              {listaTipos.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Rotulo>
          <Rotulo texto="Impacto">
            <select name="impacto" defaultValue={oc.impacto} className={campo} required>
              <option value="">Escolha…</option>
              {IMPACTOS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Rotulo>
          <Rotulo texto="Minutos perdidos"><input name="minutosPerdidos" type="number" min={0} max={1440} step={1} defaultValue={oc.minutosPerdidos} className={campo} required /></Rotulo>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Rotulo texto="O que aconteceu?"><textarea name="descricao" defaultValue={oc.descricao} rows={3} maxLength={3000} className={campo} required /></Rotulo>
          <Rotulo texto="Como foi tratado?"><textarea name="acaoRealizada" defaultValue={oc.acaoRealizada} rows={3} maxLength={3000} className={campo} required /></Rotulo>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <Rotulo texto="Situação">
            <select name="situacao" value={sit} onChange={(e) => setSit(e.target.value)} className={peq} required>
              <option value="">Escolha…</option>
              {SITUACOES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Rotulo>
        </div>
        {sit && sit !== "Resolvido" && (
          <div className="grid gap-4 rounded-xl bg-fundo p-4 md:grid-cols-[2fr_1fr_auto]">
            <Rotulo texto="Ação pendente"><textarea name="acaoPendente" defaultValue={oc.acaoPendente} rows={2} maxLength={3000} className={campo} required /></Rotulo>
            <Rotulo texto="Quem cuida">
              <select name="responsavel" defaultValue={oc.responsavel} className={campo} required>
                <option value="">Escolha…</option>
                {usuarios.map((x) => <option key={x.email} value={x.email}>{x.nome}</option>)}
              </select>
            </Rotulo>
            <Rotulo texto="Prazo"><input type="date" name="prazo" defaultValue={oc.prazo} className={peq} required /></Rotulo>
            <p className="text-xs text-tinta-3 md:col-span-3">Quem cuida recebe um aviso no sininho; a pendência aparece como vencida depois do fim do dia do prazo.</p>
          </div>
        )}
      </fieldset>
      {pode && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={enviando} className={botao}>{enviando ? "Salvando..." : oc.id ? "Salvar ocorrência" : "Registrar ocorrência"}</button>
          <Mensagens estado={estado} />
        </div>
      )}
    </form>
  );
}

/** Ocorrência já registrada: resumo, com o formulário aberto ao clicar em "Editar". */
export function CartaoOcorrencia({ liveId, oc, tipos, usuarios, pode, resumo }: {
  liveId: string; oc: OcorrenciaTela; tipos: Record<string, string[]>; usuarios: { email: string; nome: string }[]; pode: boolean; resumo: React.ReactNode;
}) {
  const [editando, setEditando] = useState(false);
  return (
    <div id={`oc-${oc.id}`} className="scroll-mt-24 rounded-xl border border-borda p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">{resumo}</div>
        {pode && <button type="button" onClick={() => setEditando(!editando)} className={botaoSec + " py-1.5 text-sm"}>{editando ? "Fechar" : "Editar"}</button>}
      </div>
      {editando && <div className="mt-4 border-t border-grade pt-4"><FormOcorrencia liveId={liveId} oc={oc} tipos={tipos} usuarios={usuarios} pode={pode} aoSalvar={() => setEditando(false)} /></div>}
    </div>
  );
}

export function NovaOcorrencia(p: { liveId: string; tipos: Record<string, string[]>; usuarios: { email: string; nome: string }[] }) {
  const [aberto, setAberto] = useState(false);
  const [n, setN] = useState(0);
  if (!aberto) return <button type="button" onClick={() => setAberto(true)} className={botaoSec}>+ Registrar ocorrência</button>;
  return (
    <div className="rounded-xl border border-online/40 bg-realce/20 p-4">
      <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold text-online">Nova ocorrência</h3>
        <button type="button" onClick={() => setAberto(false)} className="text-sm text-tinta-2 hover:text-online">Cancelar</button></div>
      <FormOcorrencia key={n} {...p} pode aoSalvar={() => { setN(n + 1); setAberto(false); }} />
    </div>
  );
}

// ---------- Comentários (na página da live) ----------

export type ComentarioTela = { id: string; autorNome: string; texto: string; quando: string; editado: boolean; restanteS: number };

function Comentario({ c, moderar }: { c: ComentarioTela; moderar: boolean }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoAlterarComentario, {});
  const [resta, setResta] = useState(c.restanteS);
  const [modo, setModo] = useState<"" | "editar" | "excluir">("");
  useEffect(() => {
    if (resta <= 0) return;
    const t = setInterval(() => setResta((r) => r - 1), 1000);
    return () => clearInterval(t);
  }, [resta]);
  useEffect(() => { if (estado.ok) setModo(""); }, [estado]);
  const meu = resta > 0;
  return (
    <li className="py-3">
      <p className="text-xs text-tinta-3"><span className="font-medium text-tinta-2">{c.autorNome}</span> · {c.quando}{c.editado && " · editado"}</p>
      {modo === "editar" ? (
        <form action={enviar} className="mt-2 space-y-2">
          <input type="hidden" name="id" value={c.id} /><input type="hidden" name="acao" value="editar" />
          <textarea name="texto" defaultValue={c.texto} rows={3} maxLength={3000} className={campo} required />
          <div className="flex gap-2"><button disabled={enviando} className={botao + " py-1.5 text-sm"}>Salvar</button><button type="button" onClick={() => setModo("")} className={botaoSec + " py-1.5 text-sm"}>Cancelar</button></div>
        </form>
      ) : <p className="mt-1 text-sm break-words whitespace-pre-line text-tinta">{c.texto}</p>}
      {modo === "excluir" && (
        <form action={enviar} className="mt-2 flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={c.id} /><input type="hidden" name="acao" value="excluir" />
          {!meu && <Rotulo texto="Motivo da exclusão"><input name="motivo" maxLength={500} className={peq + " w-72"} required /></Rotulo>}
          <button disabled={enviando} className="rounded-lg bg-critico px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">Excluir</button>
          <button type="button" onClick={() => setModo("")} className={botaoSec + " py-1.5 text-sm"}>Cancelar</button>
        </form>
      )}
      {!modo && (meu || moderar) && (
        <div className="mt-1.5 flex gap-3 text-xs">
          {meu && <button type="button" onClick={() => setModo("editar")} className="text-online hover:underline">Editar</button>}
          <button type="button" onClick={() => setModo("excluir")} className="text-critico hover:underline">Excluir</button>
          {meu && <span className="num text-tinta-3">dá para mudar por mais {Math.floor(resta / 60)}:{String(resta % 60).padStart(2, "0")}</span>}
        </div>
      )}
      <Mensagens estado={estado.erro ? estado : {}} />
    </li>
  );
}

export function Comentarios({ liveId, itens, podeComentar, moderar }: { liveId: string; itens: ComentarioTela[]; podeComentar: boolean; moderar: boolean }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoComentar, {});
  const [n, setN] = useState(0);
  useEffect(() => { if (estado.ok) setN((x) => x + 1); }, [estado]);
  return (
    <div>
      {itens.length ? <ul className="divide-y divide-grade">{itens.map((c) => <Comentario key={c.id} c={c} moderar={moderar} />)}</ul>
        : <p className="text-sm text-tinta-3">Nenhum comentário ainda.</p>}
      {podeComentar && (
        <form key={n} action={enviar} className="mt-4 space-y-2">
          <input type="hidden" name="liveId" value={liveId} />
          <label className="sr-only" htmlFor="novo-comentario">Novo comentário</label>
          <textarea id="novo-comentario" name="texto" rows={2} maxLength={3000} placeholder="Escreva um comentário para a equipe (ex.: cliente confirmou o envio dos produtos)" className={campo} required />
          <div className="flex flex-wrap items-center gap-3">
            <button disabled={enviando} className={botao + " py-2 text-sm"}>{enviando ? "Publicando..." : "Publicar"}</button>
            <Mensagens estado={estado.erro ? estado : {}} />
          </div>
        </form>
      )}
    </div>
  );
}
