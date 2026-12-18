"use client";

import { useActionState, useState } from "react";
import { botao, campo, Mensagens, Rotulo } from "../../../usuarios/formularios";
import { Bloco } from "../../../estudios/editores";
import { acaoSalvarTipos, type Estado } from "../acoes";

export function EditorTipos({ tipos }: { tipos: { categoria: string; tipo: string; ativo: boolean }[] }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoSalvarTipos, {});
  const [cat, setCat] = useState("");
  const categorias = [...new Set(tipos.map((t) => t.categoria))];
  return (
    <form action={enviar} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {categorias.map((c) => (
          <Bloco key={c} titulo={c}>
            <ul className="space-y-1.5">
              {tipos.map((t, i) => t.categoria !== c ? null : (
                <li key={i}>
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                    <input type="checkbox" name="ativo" value={i} defaultChecked={t.ativo} className="size-4 accent-online" />
                    <span className={t.ativo ? "text-tinta" : "text-tinta-3 line-through"}>{t.tipo}</span>
                  </label>
                </li>
              ))}
            </ul>
          </Bloco>
        ))}
      </div>
      <Bloco titulo="Tipo novo" subtitulo="Escolha uma categoria existente ou escreva uma nova.">
        <div className="grid gap-4 md:grid-cols-3">
          <Rotulo texto="Categoria">
            <select name="categoria" value={cat} onChange={(e) => setCat(e.target.value)} className={campo}>
              <option value="">Nova categoria…</option>
              {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Rotulo>
          {!cat && <Rotulo texto="Nome da categoria nova"><input name="novaCategoria" maxLength={60} className={campo} /></Rotulo>}
          <Rotulo texto="Tipo"><input name="novoTipo" maxLength={80} className={campo} /></Rotulo>
        </div>
      </Bloco>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={enviando} className={botao}>{enviando ? "Salvando..." : "Salvar catálogo"}</button>
        <Mensagens estado={estado} />
      </div>
    </form>
  );
}
