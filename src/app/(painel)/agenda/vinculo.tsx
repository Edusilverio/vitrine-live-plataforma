"use client";

import { useActionState, useState } from "react";
import { botao, botaoSec, Mensagens } from "../usuarios/formularios";
import { acaoVincularTikTok, type Estado } from "./acoes";

export type Candidata = { room_id: string; creator: string; nome: string; data: string; inicio: string; duracao: string; gmv: string | null; sobrepoe: boolean };

/** Escolha manual da(s) live(s) do TikTok que correspondem à live da agenda. */
export function VinculoTikTok({ id, candidatas, marcadas, manual }: { id: string; candidatas: Candidata[]; marcadas: string[]; manual: boolean }) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(acaoVincularTikTok, {});
  const [aberto, setAberto] = useState(false);
  const [sel, setSel] = useState<string[]>(marcadas);
  if (!aberto) return <button type="button" onClick={() => setAberto(true)} className={botaoSec}>{manual ? "Mudar a ligação…" : "Corrigir a ligação…"}</button>;
  return (
    <form action={enviar} className="space-y-3 rounded-xl border border-borda p-4">
      <input type="hidden" name="id" value={id} />
      {candidatas.length ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-tinta">Lives das contas da marca neste dia</legend>
          <ul className="space-y-1.5">
            {candidatas.map((c) => (
              <li key={c.room_id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-borda px-3 py-2 text-sm hover:bg-fundo">
                  <input type="checkbox" name="rooms" value={c.room_id} checked={sel.includes(c.room_id)} className="size-4 accent-[#2b2f77]"
                    onChange={(e) => setSel(e.target.checked ? [...sel, c.room_id] : sel.filter((r) => r !== c.room_id))} />
                  <span className="num">{c.data.split("-").reverse().join("/").slice(0, 5)} {c.inicio} · {c.duracao}</span>
                  <span className="text-tinta-2">@{c.creator}</span>
                  {c.gmv && <span className="num ml-auto text-tinta-2">{c.gmv}</span>}
                  {!c.sobrepoe && <span className="text-xs text-tinta-3">fora do horário</span>}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : <p className="text-sm text-tinta-2">Nenhuma live das contas da marca neste dia.</p>}
      <Mensagens estado={estado} />
      <div className="flex flex-wrap gap-2">
        {candidatas.length > 0 && <button type="submit" name="modo" value="manual" disabled={enviando || !sel.length} className={botao}>Ligar às marcadas</button>}
        <button type="submit" name="modo" value="nenhuma" disabled={enviando} className={botaoSec}>Não houve live no TikTok</button>
        {manual && <button type="submit" name="modo" value="auto" disabled={enviando} className={botaoSec}>Voltar ao automático</button>}
        <button type="button" onClick={() => setAberto(false)} className={botaoSec}>Fechar</button>
      </div>
    </form>
  );
}
