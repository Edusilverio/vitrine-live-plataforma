"use client";

import { useActionState, useState } from "react";
import { botao, botaoSec, campo, Mensagens, Rotulo } from "../../usuarios/formularios";
import { Bloco } from "../../estudios/editores";
import { acaoContrapropor, acaoDecidir, acaoResponder, acaoRetirar, acaoSolicitarLive, acaoSolicitarMudanca, type Estado } from "./acoes";

const PLATAFORMAS = ["TikTok Shop", "Shopee", "Mercado Livre", "Instagram", "YouTube", "Kwai", "Outra"];
const peq = campo.replace("w-full ", "") + " py-2 text-sm";
type Opcao = { id: string; nome: string };

function Horario({ estudios, v, muda }: { estudios: Opcao[]; v: { estudioId: string; data: string; inicio: string; fim: string }; muda: (p: Partial<typeof v>) => void }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Rotulo texto="Estúdio">
        <select name="estudioId" value={v.estudioId} onChange={(e) => muda({ estudioId: e.target.value })} className={peq} required>
          <option value="">Escolha…</option>
          {estudios.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
      </Rotulo>
      <Rotulo texto="Data"><input type="date" name="data" value={v.data} onChange={(e) => muda({ data: e.target.value })} className={peq} required /></Rotulo>
      <Rotulo texto="Início"><input name="inicio" value={v.inicio} onChange={(e) => muda({ inicio: e.target.value })} inputMode="numeric" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" className={peq + " w-24"} required /></Rotulo>
      <Rotulo texto="Fim"><input name="fim" value={v.fim} onChange={(e) => muda({ fim: e.target.value })} inputMode="numeric" placeholder="HH:MM" pattern="([01][0-9]|2[0-4]):[0-5][0-9]" className={peq + " w-24"} title="Fim antes do início = termina depois da meia-noite" required /></Rotulo>
    </div>
  );
}

// ---------- Pedir live nova ----------

export function FormSolicitarLive({ estudios, marcas, inicial }: { estudios: Opcao[]; marcas: (Opcao & { accountManager: string })[]; inicial: { estudioId: string; data: string; inicio: string; fim: string } }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoSolicitarLive, {});
  const [h, setH] = useState(inicial);
  const [marcaId, setMarca] = useState("");
  const [am, setAm] = useState("");
  const [plats, setPlats] = useState<string[]>(["TikTok Shop"]);
  return (
    <form action={enviar} className="space-y-5">
      <Bloco titulo="O que, onde e quando" subtitulo="O horário fica pré-reservado para você enquanto o pedido estiver em análise.">
        <Rotulo texto="Marca">
          <select name="marcaId" value={marcaId} onChange={(e) => { setMarca(e.target.value); setAm(am || marcas.find((m) => m.id === e.target.value)?.accountManager || ""); }} className={campo} required>
            <option value="">Escolha…</option>
            {marcas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </Rotulo>
        <div className="mt-4"><Horario estudios={estudios} v={h} muda={(p) => setH((x) => ({ ...x, ...p }))} /></div>
        <fieldset className="mt-4">
          <legend className="mb-2 text-sm font-medium text-tinta">Plataformas</legend>
          <div className="flex flex-wrap gap-2">
            {PLATAFORMAS.map((p) => {
              const on = plats.includes(p);
              return (
                <label key={p} className={"cursor-pointer rounded-full border px-3 py-1.5 text-sm transition has-focus-visible:ring-2 has-focus-visible:ring-online " + (on ? "border-online bg-realce font-medium text-online" : "border-borda text-tinta-2 hover:bg-fundo")}>
                  <input type="checkbox" name="plataformas" value={p} checked={on} className="sr-only" onChange={() => setPlats(on ? plats.filter((x) => x !== p) : [...plats, p])} />{p}
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Rotulo texto="Account manager"><input name="accountManager" value={am} onChange={(e) => setAm(e.target.value)} className={campo} maxLength={150} required /></Rotulo>
        </div>
      </Bloco>
      <Bloco titulo="Detalhes do pedido">
        <div className="space-y-4">
          <Rotulo texto="Observações para a operação"><textarea name="observacoes" rows={3} maxLength={5000} className={campo} /></Rotulo>
          <Rotulo texto="Por que este horário? (opcional)"><textarea name="justificativa" rows={2} maxLength={5000} className={campo} /></Rotulo>
        </div>
      </Bloco>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={enviando} className={botao}>{enviando ? "Enviando..." : "Enviar pedido"}</button>
        <Mensagens estado={estado} />
      </div>
    </form>
  );
}

// ---------- Pedir alteração ou cancelamento (na página da live) ----------

export function FormMudanca({ liveId, versao, estudios, atual, alterar, cancelar }: {
  liveId: string; versao: string; estudios: Opcao[]; atual: { estudioId: string; data: string; inicio: string; fim: string }; alterar: boolean; cancelar: boolean;
}) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoSolicitarMudanca, {});
  const [tipo, setTipo] = useState<"" | "ALTERACAO" | "CANCELAMENTO">("");
  const [h, setH] = useState(atual);
  if (!tipo) return (
    <div className="flex flex-wrap gap-2">
      {alterar && <button type="button" onClick={() => setTipo("ALTERACAO")} className={botaoSec}>Pedir mudança de horário…</button>}
      {cancelar && <button type="button" onClick={() => setTipo("CANCELAMENTO")} className={botaoSec + " text-critico"}>Pedir cancelamento…</button>}
    </div>
  );
  return (
    <form action={enviar} className="space-y-4">
      <input type="hidden" name="liveId" value={liveId} /><input type="hidden" name="versao" value={versao} /><input type="hidden" name="tipo" value={tipo} />
      <p className="text-sm font-medium text-tinta">{tipo === "ALTERACAO" ? "Novo horário pedido" : "Pedir o cancelamento desta live"}</p>
      {tipo === "ALTERACAO" && <Horario estudios={estudios} v={h} muda={(p) => setH((x) => ({ ...x, ...p }))} />}
      <Rotulo texto="Motivo"><textarea name="justificativa" rows={2} required minLength={5} maxLength={5000} className={campo} /></Rotulo>
      <Mensagens estado={estado} />
      <div className="flex gap-2">
        <button type="submit" disabled={enviando} className={botao}>{enviando ? "Enviando..." : "Enviar pedido"}</button>
        <button type="button" onClick={() => setTipo("")} className={botaoSec}>Voltar</button>
      </div>
    </form>
  );
}

// ---------- Decisão, contraproposta, resposta e retirada ----------

export function Decidir({ id, versao, contrapropor, estudios, atual }: { id: string; versao: number; contrapropor: boolean; estudios: Opcao[]; atual: { estudioId: string; data: string; inicio: string; fim: string } }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoDecidir, {});
  const [cp, contra, contraEnviando] = useActionState<Estado, FormData>(acaoContrapropor, {});
  const [modo, setModo] = useState<"" | "recusar" | "contra">("");
  const [h, setH] = useState(atual);
  return (
    <div className="space-y-4">
      {modo !== "contra" && (
        <form action={enviar} className="space-y-3">
          <input type="hidden" name="id" value={id} /><input type="hidden" name="versao" value={versao} />
          {modo === "recusar"
            ? <Rotulo texto="Motivo da recusa"><textarea name="motivo" rows={2} required minLength={5} maxLength={5000} className={campo} /></Rotulo>
            : <Rotulo texto="Comentário (opcional)"><input name="motivo" maxLength={5000} className={campo} /></Rotulo>}
          <Mensagens estado={estado} />
          <div className="flex flex-wrap gap-2">
            {modo === "recusar" ? <>
              <button type="submit" name="decisao" value="RECUSAR" disabled={enviando} className="rounded-lg bg-critico px-4 py-2.5 font-semibold text-white transition hover:brightness-95 disabled:opacity-50">{enviando ? "Enviando..." : "Confirmar recusa"}</button>
              <button type="button" onClick={() => setModo("")} className={botaoSec}>Voltar</button>
            </> : <>
              <button type="submit" name="decisao" value="APROVAR" disabled={enviando} className={botao}>{enviando ? "Aprovando..." : "Aprovar e aplicar na agenda"}</button>
              {contrapropor && <button type="button" onClick={() => setModo("contra")} className={botaoSec}>Propor outro horário…</button>}
              <button type="button" onClick={() => setModo("recusar")} className={botaoSec + " text-critico"}>Recusar…</button>
            </>}
          </div>
        </form>
      )}
      {modo === "contra" && (
        <form action={contra} className="space-y-3">
          <input type="hidden" name="id" value={id} /><input type="hidden" name="versao" value={versao} />
          <p className="text-sm font-medium text-tinta">Horário proposto</p>
          <Horario estudios={estudios} v={h} muda={(p) => setH((x) => ({ ...x, ...p }))} />
          <Rotulo texto="Por que o horário pedido não serve"><textarea name="motivo" rows={2} required minLength={5} maxLength={5000} className={campo} /></Rotulo>
          <Mensagens estado={cp} />
          <div className="flex gap-2">
            <button type="submit" disabled={contraEnviando} className={botao}>{contraEnviando ? "Enviando..." : "Enviar contraproposta"}</button>
            <button type="button" onClick={() => setModo("")} className={botaoSec}>Voltar</button>
          </div>
        </form>
      )}
    </div>
  );
}

export function Responder({ id, versao }: { id: string; versao: number }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoResponder, {});
  const [recusar, setRecusar] = useState(false);
  return (
    <form action={enviar} className="space-y-3">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="versao" value={versao} />
      {recusar && <Rotulo texto="Por que o horário proposto não serve"><textarea name="motivo" rows={2} required minLength={5} maxLength={5000} className={campo} /></Rotulo>}
      <Mensagens estado={estado} />
      <div className="flex flex-wrap gap-2">
        {recusar ? <>
          <button type="submit" name="resposta" value="RECUSAR" disabled={enviando} className={botao}>{enviando ? "Enviando..." : "Enviar resposta"}</button>
          <button type="button" onClick={() => setRecusar(false)} className={botaoSec}>Voltar</button>
        </> : <>
          <button type="submit" name="resposta" value="ACEITAR" disabled={enviando} className={botao}>{enviando ? "Aplicando..." : "Aceitar o horário proposto"}</button>
          <button type="button" onClick={() => setRecusar(true)} className={botaoSec}>Não serve…</button>
        </>}
      </div>
    </form>
  );
}

export function Retirar({ id, versao }: { id: string; versao: number }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoRetirar, {});
  return (
    <form action={enviar} onSubmit={(e) => { if (!confirm("Retirar este pedido? O horário pré-reservado fica livre.")) e.preventDefault(); }} className="space-y-2">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="versao" value={versao} />
      <Mensagens estado={estado} />
      <button type="submit" disabled={enviando} className={botaoSec}>{enviando ? "Retirando..." : "Retirar pedido"}</button>
    </form>
  );
}
