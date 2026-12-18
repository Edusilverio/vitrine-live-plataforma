"use client";

import { useState } from "react";
import { AREAS, emBreve, NOME_PERMISSAO, POR_ESTUDIO } from "@/lib/auth/papeis";

export type EstudioOpcao = { id: string; nome: string; categoria: string };

/** Interruptor (switch): trilho índigo e bolinha coral quando ligado. */
export function Interruptor({ ligado, onChange, rotulo, desabilitado = false }: {
  ligado: boolean; onChange: (v: boolean) => void; rotulo: string; desabilitado?: boolean;
}) {
  return (
    <button
      type="button" role="switch" aria-checked={ligado} aria-label={rotulo} disabled={desabilitado}
      onClick={() => onChange(!ligado)}
      className={"relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-online disabled:cursor-not-allowed disabled:opacity-45 "
        + (ligado ? "bg-marca dark:bg-online" : "bg-[#cbd5d1] dark:bg-[#3a4a46]")}
    >
      <span aria-hidden className={"absolute left-[3px] size-4 rounded-full shadow-sm transition-transform " + (ligado ? "translate-x-4 bg-livestream" : "bg-white")} />
    </button>
  );
}

const ICONES: Record<string, React.ReactNode> = {
  resultados: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  cadastros: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  consulta: <><circle cx="12" cy="12" r="3" /><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z" /></>,
  solicitacoes: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V2h6v2M9 10h6M9 15h6" /></>,
  operacao: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 2v6M17 2v6M3 11h18" /></>,
  poslive: <path d="M4 3h16v18H4zM8 12l3 3 5-6" />,
  gestao: <><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M5 19l3-3M16 8l3-3" /></>,
  administracao: <><circle cx="9" cy="8" r="4" /><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11l2 2 4-4" /></>,
};

type Props = {
  /** Chaves ligadas. */
  valor: Set<string>;
  definir: (chaves: string[], ligado: boolean) => void;
  /** Chaves do perfil (na tela do usuário): marca o que está diferente do perfil. */
  base?: Set<string>;
  podeMexer: (chave: string) => boolean;
};

/** Permissões gerais em cartões por área, com "habilitar todas" e contagem. */
export function GradePermissoes({ valor, definir, base, podeMexer }: Props) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {AREAS.map((area) => {
        const ids = area.itens.map((i) => i.id);
        const n = ids.filter((k) => valor.has(k)).length;
        const mexiveis = ids.filter(podeMexer);
        const todas = mexiveis.every((k) => valor.has(k));
        const areaEmBreve = area.itens.every((i) => emBreve(area, i));
        return (
          <section key={area.id} className="flex flex-col rounded-xl border border-borda bg-superficie p-4" aria-labelledby={`area-${area.id}`}>
            <div className="flex items-center gap-3 border-b border-grade pb-3">
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-realce text-online">
                <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">{ICONES[area.id]}</svg>
              </span>
              <div className="min-w-0 flex-1">
                <h3 id={`area-${area.id}`} className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-online">
                  {area.nome}
                  {areaEmBreve && <span className="rounded-full bg-fundo px-2 py-0.5 text-[10px] font-medium tracking-wide text-tinta-3 uppercase" title="As telas chegam nas próximas versões; a permissão já pode ser definida">em breve</span>}
                </h3>
                <p className="num text-xs text-tinta-3">{n} de {ids.length} habilitadas</p>
              </div>
              {mexiveis.length > 0 && (
                <button type="button" onClick={() => definir(mexiveis, !todas)} className="shrink-0 rounded-lg border border-borda px-2.5 py-1.5 text-xs font-medium text-online transition hover:bg-fundo">
                  {todas ? "Desabilitar todas" : "Habilitar todas"}
                </button>
              )}
            </div>
            <ul className="mt-1 divide-y divide-grade">
              {area.itens.map((i) => {
                const ligado = valor.has(i.id);
                const difere = base && base.has(i.id) !== ligado;
                return (
                  <li key={i.id} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
                    <span className="min-w-0 text-sm text-tinta" title={i.ajuda}>
                      {i.nome}
                      {i.porEstudio && <span className="ml-1.5 text-[11px] text-tinta-3">· por estúdio</span>}
                      {!areaEmBreve && emBreve(area, i) && <span className="ml-1.5 rounded bg-fundo px-1.5 py-0.5 text-[10px] text-tinta-3 uppercase" title="A tela chega nas próximas versões">em breve</span>}
                      {difere && (
                        <span className="ml-2 rounded bg-amarelo-store px-1.5 py-0.5 text-[10px] font-medium text-[#6b4a00] dark:bg-[#3a2c0a] dark:text-amarelo-friend" title={`No perfil: ${base!.has(i.id) ? "ligado" : "desligado"}`}>
                          diferente do perfil
                        </span>
                      )}
                      <span className="block text-xs leading-snug text-tinta-3">{i.ajuda}</span>
                    </span>
                    <Interruptor ligado={ligado} rotulo={i.nome} desabilitado={!podeMexer(i.id)} onChange={(v) => definir([i.id], v)} />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const CURTO: Record<string, string> = {
  "live:cadastrar": "Cadastrar", "live:cadastrar_excecao": "Cadastrar fora da regra", "live:editar": "Editar", "live:editar_excecao": "Editar fora da regra",
  "live:cancelar": "Cancelar", "live:cancelar_excecao": "Cancelar fora da regra", "live:autorizar_cancelamento": "Autorizar cancelamento",
  "live:registrar_realizacao": "Marcar realizada", "feedback:preencher": "Preencher feedback", "feedback:editar": "Editar feedback",
};

/**
 * Matriz estúdio × ação. Com "todos", a 1ª linha liga a ação em todos os estúdios, inclusive os criados depois (só em perfis).
 * Aviso em amarelo: a ação está ligada no estúdio, mas a permissão geral está desligada (não vale até ligar a geral).
 */
export function MatrizEstudios({ estudios, valor, definir, base, podeMexer, todos = false }: Props & { estudios: EstudioOpcao[]; todos?: boolean }) {
  const [copiando, setCopiando] = useState("");
  const linhas = [...(todos ? [{ id: "*", nome: "Todos os estúdios", categoria: "inclusive os criados depois" }] : []), ...estudios];
  if (!estudios.length) return <p className="text-sm text-tinta-2">Nenhum estúdio cadastrado ainda.</p>;
  const chave = (e: string, p: string) => `${e}|${p}`;
  const pelaLinhaTodos = (p: string) => todos && valor.has(chave("*", p));
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-borda">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-fundo text-[11px] tracking-wide text-tinta-3 uppercase">
            <tr>
              <th className="sticky left-0 z-10 bg-fundo px-3 py-2.5 text-left font-medium">Estúdio</th>
              {POR_ESTUDIO.map((p) => (
                <th key={p} className="px-1.5 py-2.5 text-center leading-tight font-medium" title={NOME_PERMISSAO[p]}>
                  {CURTO[p] ?? NOME_PERMISSAO[p]}
                  {!valor.has(p) && linhas.some((e) => valor.has(chave(e.id, p))) && <span className="mt-0.5 block text-[9px] font-normal normal-case text-[#8a6200] dark:text-amarelo-friend">geral desligada</span>}
                </th>
              ))}
              <th className="px-3 py-2.5 text-right font-medium"><span className="sr-only">Ações da linha</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-grade">
            {linhas.map((e) => {
              const ks = POR_ESTUDIO.map((p) => chave(e.id, p));
              const mexiveis = ks.filter(podeMexer);
              const n = ks.filter((k) => valor.has(k)).length;
              const cheia = mexiveis.length > 0 && mexiveis.every((k) => valor.has(k));
              return (
                <tr key={e.id} className={e.id === "*" ? "bg-realce/50" : "hover:bg-fundo/60"}>
                  <th scope="row" className={"sticky left-0 z-10 px-3 py-2 text-left font-normal " + (e.id === "*" ? "bg-realce" : "bg-superficie")}>
                    <span className="block font-medium text-tinta">{e.nome}</span>
                    <span className="num block text-[11px] text-tinta-3">{e.categoria} · {n} de {ks.length}</span>
                  </th>
                  {POR_ESTUDIO.map((p) => {
                    const k = chave(e.id, p);
                    const herdado = e.id !== "*" && pelaLinhaTodos(p);
                    const ligado = valor.has(k) || herdado;
                    const difere = base && base.has(k) !== valor.has(k);
                    const semGeral = ligado && !valor.has(p);
                    return (
                      <td key={p} className="px-1.5 py-2 text-center">
                        <label className={"inline-grid size-8 cursor-pointer place-items-center rounded-lg transition " + (semGeral ? "ring-2 ring-amarelo-store" : difere ? "ring-2 ring-online/40" : "")}
                          title={`${NOME_PERMISSAO[p]} · ${e.nome}${herdado ? " (pela linha Todos os estúdios)" : ""}${semGeral ? " · a permissão geral está desligada" : ""}${difere ? " · diferente do perfil" : ""}`}>
                          <input type="checkbox" className="peer sr-only" checked={ligado} disabled={herdado || !podeMexer(k)} onChange={(ev) => definir([k], ev.target.checked)} />
                          <span aria-hidden className={"grid size-5 place-items-center rounded-md border text-[11px] font-bold transition peer-focus-visible:outline-2 peer-focus-visible:outline-online peer-disabled:opacity-50 "
                            + (ligado ? "border-marca bg-marca text-livestream dark:border-online dark:bg-online" : "border-borda bg-superficie text-transparent")}>✓</span>
                        </label>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {mexiveis.length > 0 && (
                      <button type="button" onClick={() => definir(mexiveis, !cheia)} className="rounded-lg border border-borda px-2 py-1 text-xs font-medium text-online transition hover:bg-fundo">
                        {cheia ? "Limpar" : "Tudo"}
                      </button>
                    )}
                    {e.id !== "*" && estudios.length > 1 && mexiveis.length > 0 && (
                      <select
                        aria-label={`Copiar permissões de outro estúdio para ${e.nome}`}
                        value={copiando === e.id ? "x" : ""}
                        onChange={(ev) => {
                          const de = ev.target.value; setCopiando("");
                          if (!de) return;
                          const ligar = POR_ESTUDIO.filter((p) => valor.has(chave(de, p))).map((p) => chave(e.id, p)).filter(podeMexer);
                          const desligar = POR_ESTUDIO.filter((p) => !valor.has(chave(de, p))).map((p) => chave(e.id, p)).filter(podeMexer);
                          definir(ligar, true); definir(desligar, false);
                        }}
                        className="ml-1.5 rounded-lg border border-borda bg-superficie px-1.5 py-1 text-xs text-tinta-2"
                      >
                        <option value="">Copiar de…</option>
                        {estudios.filter((x) => x.id !== e.id).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                      </select>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-tinta-3">
        <span><span aria-hidden className="mr-1 inline-block size-3 rounded ring-2 ring-amarelo-store align-middle" />ligada no estúdio, mas a permissão geral está desligada (não vale)</span>
        {base && <span><span aria-hidden className="mr-1 inline-block size-3 rounded ring-2 ring-online/40 align-middle" />diferente do perfil</span>}
      </p>
    </div>
  );
}
