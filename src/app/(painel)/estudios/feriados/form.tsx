"use client";

import { useActionState } from "react";
import { botao, campo, Mensagens, Rotulo } from "../../usuarios/formularios";
import { acaoSalvarFeriado, type Estado } from "../acoes";

export function FormFeriado() {
  const [estado, acao, enviando] = useActionState<Estado, FormData>(acaoSalvarFeriado, {});
  return (
    <form action={acao} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[11rem_1fr_auto] sm:items-end">
        <Rotulo texto="Data"><input type="date" name="data" required className={campo} /></Rotulo>
        <Rotulo texto="Feriado"><input name="descricao" required maxLength={120} placeholder="Ex.: Natal" className={campo} /></Rotulo>
        <button type="submit" disabled={enviando} className={botao}>{enviando ? "Salvando..." : "Adicionar"}</button>
      </div>
      <Mensagens estado={estado} />
    </form>
  );
}
