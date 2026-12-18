"use client";

import { useActionState } from "react";
import { acaoTrocarSenha, type EstadoSenha } from "./acoes";

const campo =
  "w-full rounded-lg border border-borda bg-superficie px-3.5 py-2.5 text-tinta outline-none transition focus:border-online focus:ring-2 focus:ring-online/15";

export function FormTrocarSenha({ primeiro }: { primeiro: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoSenha, FormData>(acaoTrocarSenha, {});
  return (
    <form action={acao} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-tinta">{primeiro ? "Senha provisória" : "Senha atual"}</span>
        <input name="atual" type="password" autoComplete="current-password" required autoFocus className={campo} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-tinta">Nova senha</span>
        <input name="nova" type="password" autoComplete="new-password" required minLength={10} className={campo} />
        <span className="mt-1 block text-xs text-tinta-3">Pelo menos 10 caracteres, com letras e números.</span>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-tinta">Confirme a nova senha</span>
        <input name="confirmacao" type="password" autoComplete="new-password" required className={campo} />
      </label>
      {estado.erro && (
        <p role="alert" className="flex items-center gap-2 rounded-lg bg-critico/8 px-3 py-2 text-sm text-critico">
          <span aria-hidden>⚠</span> {estado.erro}
        </p>
      )}
      {estado.ok && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-bom/10 px-3 py-2 text-sm text-bom">
          <span aria-hidden>✓</span> {estado.ok}
        </p>
      )}
      <button
        type="submit" disabled={enviando}
        className="w-full rounded-lg bg-livestream px-4 py-2.5 font-semibold text-marca transition hover:bg-livestream-600 disabled:opacity-60"
      >
        {enviando ? "Salvando..." : primeiro ? "Criar minha senha" : "Trocar senha"}
      </button>
    </form>
  );
}
