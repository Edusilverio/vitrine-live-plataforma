"use client";

import { useActionState } from "react";
import { entrar, type EstadoLogin } from "./acoes";

export function FormularioLogin({ voltar }: { voltar: string }) {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(entrar, {});
  return (
    <form action={acao} className="space-y-5">
      <input type="hidden" name="voltar" value={voltar} />
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-tinta">E-mail</span>
        <input
          name="email" type="email" autoComplete="username" required autoFocus={!estado.email}
          defaultValue={estado.email} key={estado.email ?? "vazio"}
          className="w-full rounded-lg border border-borda bg-superficie px-3.5 py-2.5 text-tinta outline-none transition focus:border-online focus:ring-2 focus:ring-online/15"
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-tinta">Senha</span>
        <input
          name="senha" type="password" autoComplete="current-password" required autoFocus={!!estado.email}
          className="w-full rounded-lg border border-borda bg-superficie px-3.5 py-2.5 text-tinta outline-none transition focus:border-online focus:ring-2 focus:ring-online/15"
        />
      </label>
      {estado.erro && (
        <p role="alert" className="flex items-center gap-2 rounded-lg bg-critico/8 px-3 py-2 text-sm text-critico">
          <span aria-hidden>⚠</span> {estado.erro}
        </p>
      )}
      <button
        type="submit" disabled={enviando}
        className="w-full rounded-lg bg-livestream px-4 py-2.5 font-semibold text-marca transition hover:bg-livestream-600 disabled:opacity-60"
      >
        {enviando ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}
