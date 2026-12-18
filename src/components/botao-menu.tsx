"use client";

import { IconeMenu } from "./icones";

/** Botão do menu no celular: abre a gaveta da barra lateral (que escuta o evento). */
export function BotaoMenu() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("vl:abrir-menu"))}
      className="-ml-2 rounded-lg p-2 text-tinta transition hover:bg-fundo md:hidden"
      aria-label="Abrir menu"
    >
      <IconeMenu className="size-6" />
    </button>
  );
}
