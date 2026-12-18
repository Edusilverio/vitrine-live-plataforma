"use client";

import { useEffect, useState } from "react";
import { IconeLua, IconeSol } from "./icones";

export const CHAVE_TEMA = "vl:tema";

/** Alterna claro/escuro. A classe inicial é posta antes da pintura pelo script de app/layout.tsx. */
export function BotaoTema() {
  const [escuro, setEscuro] = useState<boolean | null>(null);
  useEffect(() => setEscuro(document.documentElement.classList.contains("dark")), []);

  function alternar() {
    const novo = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", novo);
    try { localStorage.setItem(CHAVE_TEMA, novo ? "escuro" : "claro"); } catch {}
    setEscuro(novo);
  }

  const rotulo = escuro ? "Usar tema claro" : "Usar tema escuro";
  return (
    <button type="button" onClick={alternar} title={rotulo} aria-label={rotulo}
      className="rounded-lg p-2 text-tinta-2 transition hover:bg-fundo hover:text-online">
      {/* Antes de montar, não sabemos o tema: mostra a lua (padrão claro) sem piscar o layout. */}
      {escuro ? <IconeSol /> : <IconeLua />}
    </button>
  );
}
