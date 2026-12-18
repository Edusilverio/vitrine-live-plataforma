"use client";

import { useActionState, useState } from "react";
import { botao, botaoSec, campo, Mensagens, Rotulo } from "../usuarios/formularios";
import { BarraSalvar, Bloco, useSujo } from "../estudios/editores";
import { acaoCancelarLive, acaoExcluirBloqueio, acaoRealizada, acaoSalvarBloqueio, acaoSalvarLive, type Estado } from "./acoes";

const PLATAFORMAS = ["TikTok Shop", "Shopee", "Mercado Livre", "Instagram", "YouTube", "Kwai", "Outra"];
const EQUIPE = [["liveSeller", "Live seller", "LIVE_SELLER"], ["especialista", "Especialista", "ESPECIALISTA"], ["moderador", "Moderador", "MODERADOR"], ["tecnicoAV", "Técnico de AV", "TECNICO_AV"]] as const;
const PRAZO_H = 48;
const peq = campo.replace("w-full ", "") + " py-2 text-sm";

export type LiveTela = {
  id: string; versao: string; tipo: "LIVE" | "COMPROMISSO"; estudioId: string; data: string; inicio: string; fim: string; marcaId: string; descricao: string;
  plataformas: string[]; status: string; accountManager: string; observacoes: string;
  liveSeller: string; especialista: string; moderador: string; tecnicoAV: string;
};
export type OpcoesLive = {
  estudios: { id: string; nome: string; montagemMin: number }[];
  marcas: { id: string; nome: string; accountManager: string }[];
  pessoas: { nome: string; funcoes: string[]; estudios: string[] }[];
};

export function EditorLive({ l, op, pode, equipeOriginal }: { l: LiveTela; op: OpcoesLive; pode: boolean; equipeOriginal?: string }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoSalvarLive, {});
  const [v, setV] = useState(l);
  const muda = (p: Partial<LiveTela>) => setV((x) => ({ ...x, ...p }));
  const sujo = useSujo(JSON.stringify(v), estado);
  const novo = !l.id;
  const live = v.tipo === "LIVE";
  const inicioMs = Date.parse(`${v.data}T${v.inicio}:00-03:00`);
  const originalMs = novo ? inicioMs : Date.parse(`${l.data}T${l.inicio}:00-03:00`);
  const mudouHorario = novo || v.data !== l.data || v.inicio !== l.inicio || v.fim !== l.fim || v.estudioId !== l.estudioId || v.status !== l.status || v.marcaId !== l.marcaId;
  const agora = Date.now();
  const foraDaRegra = mudouHorario && Number.isFinite(inicioMs) && Math.min(inicioMs, originalMs) - agora < PRAZO_H * 3_600_000;
  const pessoas = (funcao: string) => op.pessoas.filter((p) => p.funcoes.includes(funcao) && (p.estudios.includes("TODOS") || p.estudios.includes(v.estudioId))).map((p) => p.nome);
  const est = op.estudios.find((e) => e.id === v.estudioId);

  return (
    <form action={enviar} className="space-y-5">
      <input type="hidden" name="id" value={l.id} />
      <input type="hidden" name="versao" value={l.versao} />
      <fieldset disabled={!pode} className="space-y-5">
        <Bloco titulo={novo ? "O que, onde e quando" : "Dados da live"} subtitulo={est ? `Montagem de ${est.montagemMin} min antes do início: o estúdio precisa estar livre nesse tempo também.` : undefined}>
          <div className="mb-4 flex gap-1 rounded-lg bg-fundo p-1 sm:w-fit" role="radiogroup" aria-label="Tipo">
            {(["LIVE", "COMPROMISSO"] as const).map((t) => (
              <label key={t} className={"cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition " + (v.tipo === t ? "bg-superficie text-online shadow-sm" : "text-tinta-2")}>
                <input type="radio" name="tipo" value={t} checked={v.tipo === t} onChange={() => muda({ tipo: t })} className="sr-only" />{t === "LIVE" ? "Live" : "Compromisso do estúdio"}
              </label>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Rotulo texto="Estúdio">
              <select name="estudioId" value={v.estudioId} onChange={(e) => muda({ estudioId: e.target.value })} className={campo} required>
                <option value="">Escolha…</option>
                {op.estudios.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
              </select>
            </Rotulo>
            {live ? (
              <Rotulo texto="Marca">
                <select name="marcaId" value={v.marcaId} onChange={(e) => { const m = op.marcas.find((x) => x.id === e.target.value); muda({ marcaId: e.target.value, accountManager: v.accountManager || m?.accountManager || "" }); }} className={campo} required>
                  <option value="">Escolha…</option>
                  {op.marcas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                </select>
              </Rotulo>
            ) : (
              <Rotulo texto="Descrição"><input name="descricao" value={v.descricao} onChange={(e) => muda({ descricao: e.target.value })} placeholder="Gravação, visita, manutenção…" className={campo} maxLength={160} required /></Rotulo>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <Rotulo texto="Data"><input type="date" name="data" value={v.data} onChange={(e) => muda({ data: e.target.value })} className={peq} required /></Rotulo>
            <Rotulo texto="Início"><input name="inicio" value={v.inicio} onChange={(e) => muda({ inicio: e.target.value })} inputMode="numeric" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" className={peq + " w-24"} required /></Rotulo>
            <Rotulo texto="Fim"><input name="fim" value={v.fim} onChange={(e) => muda({ fim: e.target.value })} inputMode="numeric" placeholder="HH:MM" pattern="([01][0-9]|2[0-4]):[0-5][0-9]" className={peq + " w-24"} title="Fim antes do início = termina depois da meia-noite" required /></Rotulo>
            <Rotulo texto="Status">
              <select name="status" value={v.status} onChange={(e) => muda({ status: e.target.value })} className={peq}>
                {["Proposta", "Planejada", "Confirmada"].map((s) => <option key={s}>{s}</option>)}
              </select>
            </Rotulo>
          </div>
          {live && (
            <fieldset className="mt-4">
              <legend className="mb-2 text-sm font-medium text-tinta">Plataformas</legend>
              <div className="flex flex-wrap gap-2">
                {PLATAFORMAS.map((p) => {
                  const on = v.plataformas.includes(p);
                  return (
                    <label key={p} className={"cursor-pointer rounded-full border px-3 py-1.5 text-sm transition has-focus-visible:ring-2 has-focus-visible:ring-online " + (on ? "border-online bg-realce font-medium text-online" : "border-borda text-tinta-2 hover:bg-fundo")}>
                      <input type="checkbox" name="plataformas" value={p} checked={on} className="sr-only"
                        onChange={() => muda({ plataformas: on ? v.plataformas.filter((x) => x !== p) : [...v.plataformas, p] })} />{p}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
        </Bloco>

        <Bloco titulo="Equipe" subtitulo="Escolha da lista da equipe do estúdio ou escreva o nome.">
          <div className="grid gap-4 md:grid-cols-2">
            <Rotulo texto="Account manager">
              <input name="accountManager" value={v.accountManager} onChange={(e) => muda({ accountManager: e.target.value })} list="lista-am" className={campo} maxLength={150} required={live} />
              <datalist id="lista-am">{[...new Set([...pessoas("ACCOUNT_MANAGER"), ...op.marcas.map((m) => m.accountManager).filter(Boolean)])].map((n) => <option key={n} value={n} />)}</datalist>
            </Rotulo>
            {EQUIPE.map(([k, nome, funcao]) => (
              <Rotulo key={k} texto={nome}>
                <input name={k} value={v[k]} onChange={(e) => muda({ [k]: e.target.value })} list={`lista-${k}`} className={campo} maxLength={150} />
                <datalist id={`lista-${k}`}>{pessoas(funcao).map((n) => <option key={n} value={n} />)}</datalist>
              </Rotulo>
            ))}
          </div>
          {equipeOriginal && <p className="mt-3 text-xs text-tinta-3">Equipe na planilha de origem: {equipeOriginal}</p>}
        </Bloco>

        <Bloco titulo="Observações">
          <textarea name="observacoes" value={v.observacoes} onChange={(e) => muda({ observacoes: e.target.value })} rows={3} maxLength={5000} className={campo} />
          {foraDaRegra && (
            <div className="mt-4 rounded-xl border border-alerta/40 bg-amarelo-store/40 p-4">
              <p className="text-sm font-medium text-tinta">Faltam menos de {PRAZO_H} h para a live: a mudança fica fora da regra.</p>
              <p className="mb-2 text-xs text-tinta-2">Só quem tem a permissão de exceção no estúdio pode salvar, com justificativa. Ela fica no histórico.</p>
              <textarea name="justificativa" rows={2} maxLength={5000} required minLength={10} className={campo} aria-label="Justificativa" placeholder="Por que a mudança não pôde esperar?" />
            </div>
          )}
        </Bloco>
      </fieldset>
      {pode ? <BarraSalvar estado={estado} sujo={sujo || novo} enviando={enviando} voltar={`/agenda?v=dia&d=${l.data}`} rotulo={novo ? "Cadastrar" : "Salvar"} />
        : <p className="text-sm text-tinta-3">Você pode ver esta live, mas não alterá-la.</p>}
    </form>
  );
}

export function CancelarLive({ id, versao, foraDaRegra }: { id: string; versao: string; foraDaRegra: boolean }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoCancelarLive, {});
  const [aberto, setAberto] = useState(false);
  if (!aberto) return <button type="button" onClick={() => setAberto(true)} className={botaoSec + " text-critico"}>Cancelar live…</button>;
  return (
    <form action={enviar} className="space-y-3 rounded-xl border border-critico/30 p-4">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="versao" value={versao} />
      <p className="text-sm font-medium text-tinta">Cancelar esta live{foraDaRegra ? ` (menos de ${PRAZO_H} h antes: fora da regra)` : ""}</p>
      <textarea name="motivo" rows={2} required minLength={5} maxLength={5000} className={campo} aria-label="Motivo do cancelamento" placeholder="Motivo do cancelamento" />
      <Mensagens estado={estado} />
      <div className="flex gap-2">
        <button type="submit" disabled={enviando} className="rounded-lg bg-critico px-4 py-2.5 font-semibold text-white transition hover:brightness-95 disabled:opacity-50">{enviando ? "Cancelando..." : "Confirmar cancelamento"}</button>
        <button type="button" onClick={() => setAberto(false)} className={botaoSec}>Voltar</button>
      </div>
    </form>
  );
}

export function MarcarRealizada({ id }: { id: string }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoRealizada, {});
  return (
    <form action={enviar} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={enviando} className={botao}>{enviando ? "Salvando..." : "Marcar como realizada"}</button>
      <Mensagens estado={estado} />
    </form>
  );
}

export type BloqueioTela = { id: string; estudioId: string; data: string; inicio: string; fim: string; motivo: string };

export function EditorBloqueio({ b, estudios, pode }: { b: BloqueioTela; estudios: { id: string; nome: string }[]; pode: boolean }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoSalvarBloqueio, {});
  const [excl, excluir, excluindo] = useActionState<Estado, FormData>(acaoExcluirBloqueio, {});
  return (
    <div className="space-y-4">
      <form action={enviar} className="space-y-4 rounded-2xl border border-borda bg-superficie p-5 sm:p-6">
        <input type="hidden" name="id" value={b.id} />
        <fieldset disabled={!pode} className="space-y-4">
          <Rotulo texto="Estúdio">
            <select name="estudioId" defaultValue={b.estudioId} className={campo} required>
              <option value="">Escolha…</option>
              {estudios.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
          </Rotulo>
          <div className="flex flex-wrap gap-3">
            <Rotulo texto="Data"><input type="date" name="data" defaultValue={b.data} className={peq} required /></Rotulo>
            <Rotulo texto="Início"><input name="inicio" defaultValue={b.inicio} inputMode="numeric" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" className={peq + " w-24"} required /></Rotulo>
            <Rotulo texto="Fim"><input name="fim" defaultValue={b.fim} inputMode="numeric" placeholder="HH:MM" pattern="([01][0-9]|2[0-4]):[0-5][0-9]" className={peq + " w-24"} required /></Rotulo>
          </div>
          <Rotulo texto="Motivo"><input name="motivo" defaultValue={b.motivo} className={campo} maxLength={300} required placeholder="Manutenção, reserva da marca, evento do shopping…" /></Rotulo>
        </fieldset>
        <Mensagens estado={estado} />
        {pode && <button type="submit" disabled={enviando} className={botao}>{enviando ? "Salvando..." : b.id ? "Salvar" : "Bloquear"}</button>}
      </form>
      {pode && b.id && (
        <form action={excluir} onSubmit={(e) => { if (!confirm("Remover este bloqueio? O horário volta a ficar livre.")) e.preventDefault(); }}>
          <input type="hidden" name="id" value={b.id} />
          <Mensagens estado={excl} />
          <button type="submit" disabled={excluindo} className={botaoSec + " text-critico"}>{excluindo ? "Removendo..." : "Remover bloqueio"}</button>
        </form>
      )}
    </div>
  );
}
