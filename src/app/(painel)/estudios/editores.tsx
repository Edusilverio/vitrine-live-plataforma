"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { botao, botaoSec, campo, Mensagens, Rotulo } from "../usuarios/formularios";
import { Interruptor } from "../usuarios/permissoes-ui";
import { acaoSalvarEstudio, acaoSalvarMarca, acaoSalvarProfissional, type Estado } from "./acoes";

const DIAS = ["SEG", "TER", "QUA", "QUI", "SEX", "SAB", "DOM"] as const;
const NOME_DIA: Record<string, string> = { SEG: "Segunda", TER: "Terça", QUA: "Quarta", QUI: "Quinta", SEX: "Sexta", SAB: "Sábado", DOM: "Domingo" };
// Campos curtos (hora, número): sem o w-full do campo padrão, senão a largura fixa não vale.
const peq = campo.replace("w-full ", "") + " py-2 text-sm";

export function Bloco({ titulo, subtitulo, children, acao }: { titulo: string; subtitulo?: string; children: React.ReactNode; acao?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-borda bg-superficie p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-online">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 text-sm text-tinta-2">{subtitulo}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

function LinhaInterruptor({ titulo, ajuda, ligado, mudar, desabilitado }: { titulo: string; ajuda: string; ligado: boolean; mudar: (v: boolean) => void; desabilitado?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-borda px-4 py-3">
      <span><span className="block font-medium text-tinta">{titulo}</span><span className="block text-xs text-tinta-3">{ajuda}</span></span>
      <Interruptor ligado={ligado} rotulo={titulo} onChange={mudar} desabilitado={desabilitado} />
    </div>
  );
}

/** Barra fixa de salvar (mesma das telas de usuário). */
export function BarraSalvar({ estado, sujo, enviando, voltar, rotulo, desabilitado = false }: { estado: Estado; sujo: boolean; enviando: boolean; voltar: string; rotulo: string; desabilitado?: boolean }) {
  return (
    <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-borda bg-superficie/95 px-4 py-3 shadow-lg backdrop-blur">
      <div className="min-w-0 flex-1 text-sm">
        {estado.erro || (estado.ok && !sujo) ? <Mensagens estado={estado} />
          : <span className={sujo ? "font-medium text-[#8a6200] dark:text-amarelo-friend" : "text-tinta-3"}>{sujo ? "Alterações não salvas" : "Nenhuma alteração pendente"}</span>}
      </div>
      <div className="flex gap-2">
        <Link href={voltar} className={botaoSec}>Voltar</Link>
        {!desabilitado && <button type="submit" disabled={enviando || !sujo} className={botao}>{enviando ? "Salvando..." : rotulo}</button>}
      </div>
    </div>
  );
}

export function useSujo(atual: string, estado: Estado) {
  const [inicial, setInicial] = useState(atual);
  useEffect(() => { if (estado.ok && !estado.erro) setInicial(atual); }, [estado]); // eslint-disable-line react-hooks/exhaustive-deps
  const sujo = atual !== inicial;
  useEffect(() => {
    if (!sujo) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [sujo]);
  return sujo;
}

// ---------- Estúdio ----------

export type EstudioTela = {
  id: string; nome: string; nomeCompleto: string; categoria: string; ordem: number; ativo: boolean; localizacao: string; montagemMin: number;
  horario: { dia: string; abertura: string; fechamento: string; slots: number }[];
  excecoes: { data: string; fechado: boolean; abertura: string; fechamento: string; slots: number; motivo: string }[];
};
type Dia = { aberto: boolean; abertura: string; fechamento: string; slots: number };

export function EditorEstudio({ e, podeDados, podeHorario }: { e: EstudioTela; podeDados: boolean; podeHorario: boolean }) {
  const [estado, acao, enviando] = useActionState<Estado, FormData>(acaoSalvarEstudio, {});
  const [d, setD] = useState({ nome: e.nome, nomeCompleto: e.nomeCompleto, categoria: e.categoria || "PROPRIO", ordem: e.ordem, localizacao: e.localizacao, montagemMin: e.montagemMin, ativo: e.ativo });
  const [dias, setDias] = useState<Record<string, Dia>>(() => Object.fromEntries(DIAS.map((x) => {
    const h = e.horario.find((y) => y.dia === x);
    return [x, h ? { aberto: true, abertura: h.abertura, fechamento: h.fechamento, slots: h.slots } : { aberto: false, abertura: "09:00", fechamento: "18:00", slots: 1 }];
  })));
  const [exc, setExc] = useState(e.excecoes);
  const sujo = useSujo(JSON.stringify({ d, dias, exc }), estado);
  const mudarDia = (x: string, m: Partial<Dia>) => setDias((s) => ({ ...s, [x]: { ...s[x], ...m } }));
  const copiar = (para: readonly string[]) => setDias((s) => ({ ...s, ...Object.fromEntries(para.map((x) => [x, { ...s.SEG }])) }));

  return (
    <form action={acao} className="space-y-5 pb-24">
      <input type="hidden" name="id" value={e.id} />
      <input type="hidden" name="excecoes" value={JSON.stringify(exc)} />
      {d.ativo && <input type="hidden" name="ativo" value="on" />}
      {DIAS.map((x) => dias[x].aberto && <input key={x} type="hidden" name={`aberto_${x}`} value="on" />)}

      <Bloco titulo="Dados do estúdio" subtitulo={podeDados ? undefined : "Só quem configura estúdios muda estes dados."}>
        <fieldset disabled={!podeDados} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Rotulo texto="Nome curto (aparece na agenda)"><input name="nome" required maxLength={60} value={d.nome} onChange={(x) => setD({ ...d, nome: x.target.value })} className={campo} /></Rotulo>
          <Rotulo texto="Nome completo"><input name="nomeCompleto" maxLength={120} value={d.nomeCompleto} onChange={(x) => setD({ ...d, nomeCompleto: x.target.value })} className={campo} /></Rotulo>
          <Rotulo texto="Categoria">
            <select name="categoria" value={d.categoria} onChange={(x) => setD({ ...d, categoria: x.target.value })} className={campo}>
              <option value="PROPRIO">Próprio</option><option value="SHOPPING">Shopping</option><option value="EXTERNO">Externo</option>
            </select>
          </Rotulo>
          <Rotulo texto="Localização (opcional)"><input name="localizacao" maxLength={160} value={d.localizacao} onChange={(x) => setD({ ...d, localizacao: x.target.value })} className={campo} /></Rotulo>
          <Rotulo texto="Tempo de montagem (min)"><input name="montagemMin" type="number" min={0} max={600} value={d.montagemMin} onChange={(x) => setD({ ...d, montagemMin: Number(x.target.value) })} className={campo} /></Rotulo>
          <Rotulo texto="Ordem na agenda"><input name="ordem" type="number" min={1} max={999} value={d.ordem} onChange={(x) => setD({ ...d, ordem: Number(x.target.value) })} className={campo} /></Rotulo>
        </fieldset>
        <div className="mt-4 max-w-xl">
          <LinhaInterruptor titulo={d.ativo ? "Estúdio ativo" : "Estúdio inativo"} ajuda="Inativo sai da agenda e da matriz de permissões; nada é apagado." ligado={d.ativo} mudar={(v) => setD({ ...d, ativo: v })} desabilitado={!podeDados} />
        </div>
      </Bloco>

      <Bloco titulo="Horário da semana" subtitulo="Dias e horários em que o estúdio recebe lives, e quantas lives (slots de 3 h) cabem no dia. Duas lives nunca se sobrepõem no mesmo estúdio."
        acao={podeHorario && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => copiar(["TER", "QUA", "QUI", "SEX"])} className={botaoSec + " py-2 text-sm"}>Copiar segunda para os dias úteis</button>
            <button type="button" onClick={() => copiar(["TER", "QUA", "QUI", "SEX", "SAB", "DOM"])} className={botaoSec + " py-2 text-sm"}>Para todos os dias</button>
          </div>
        )}>
        <fieldset disabled={!podeHorario} className="divide-y divide-grade rounded-xl border border-borda">
          {DIAS.map((x) => {
            const h = dias[x];
            return (
              <div key={x} className="grid grid-cols-[6.5rem_auto] items-center gap-3 px-4 py-2.5 md:grid-cols-[7rem_8rem_1fr]">
                <span className="font-medium text-tinta">{NOME_DIA[x]}</span>
                <span className="flex items-center gap-2 text-sm text-tinta-2">
                  <Interruptor ligado={h.aberto} rotulo={`${NOME_DIA[x]} aberto`} onChange={(v) => mudarDia(x, { aberto: v })} desabilitado={!podeHorario} />
                  {h.aberto ? "Aberto" : "Fechado"}
                </span>
                {h.aberto && (
                  <div className="col-span-2 flex flex-wrap items-center gap-2 md:col-span-1 md:justify-end">
                    <input aria-label={`${NOME_DIA[x]}: abertura`} type="text" inputMode="numeric" placeholder="HH:MM" pattern="([01][0-9]|2[0-4]):[0-5][0-9]" name={`abertura_${x}`} value={h.abertura} onChange={(v) => mudarDia(x, { abertura: v.target.value })} className={peq + " w-24"} />
                    <span className="text-tinta-3">até</span>
                    <input aria-label={`${NOME_DIA[x]}: fechamento`} type="text" inputMode="numeric" pattern="([01][0-9]|2[0-4]):[0-5][0-9]" name={`fechamento_${x}`} value={h.fechamento} onChange={(v) => mudarDia(x, { fechamento: v.target.value })} className={peq + " w-24"} title="HH:MM (24:00 = meia-noite)" />
                    <label className="flex items-center gap-2 text-sm text-tinta-2">
                      <input aria-label={`${NOME_DIA[x]}: slots de 3 h no dia`} type="number" min={1} max={4} name={`slots_${x}`} value={h.slots} onChange={(v) => mudarDia(x, { slots: Number(v.target.value) })} className={peq + " w-20"} />
                      slots no dia
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </fieldset>
        <p className="mt-2 text-xs text-tinta-3">Fechamento aceita 24:00 (meia-noite). Estúdio sem nenhum dia aberto funciona sob demanda (ex.: operações externas).</p>
      </Bloco>

      <Bloco titulo="Exceções por data" subtitulo="Dias com horário diferente ou fechados (reforma, evento do shopping, feriado local)."
        acao={podeHorario && <button type="button" onClick={() => setExc([...exc, { data: "", fechado: true, abertura: "", fechamento: "", slots: 1, motivo: "" }])} className={botaoSec + " py-2 text-sm"}>+ Adicionar data</button>}>
        {!exc.length && <p className="text-sm text-tinta-3">Nenhuma exceção.</p>}
        <fieldset disabled={!podeHorario} className="space-y-2">
          {exc.map((x, i) => {
            const mudar = (m: Partial<typeof x>) => setExc(exc.map((y, j) => (j === i ? { ...y, ...m } : y)));
            return (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-borda px-3 py-2.5">
                <input aria-label="Data" type="date" required value={x.data} onChange={(v) => mudar({ data: v.target.value })} className={peq + " w-40"} />
                <span className="flex items-center gap-2 text-sm text-tinta-2">
                  <Interruptor ligado={x.fechado} rotulo="Fechado neste dia" onChange={(v) => mudar({ fechado: v })} desabilitado={!podeHorario} /> {x.fechado ? "Fechado" : "Horário especial"}
                </span>
                {!x.fechado && (
                  <>
                    <input aria-label="Abertura" type="text" inputMode="numeric" placeholder="HH:MM" pattern="([01][0-9]|2[0-4]):[0-5][0-9]" value={x.abertura} onChange={(v) => mudar({ abertura: v.target.value })} className={peq + " w-24"} />
                    <span className="text-tinta-3">até</span>
                    <input aria-label="Fechamento" type="text" inputMode="numeric" placeholder="HH:MM" value={x.fechamento} onChange={(v) => mudar({ fechamento: v.target.value })} className={peq + " w-24"} />
                    <input aria-label="Slots de 3 h no dia" type="number" min={1} max={4} value={x.slots} onChange={(v) => mudar({ slots: Number(v.target.value) })} className={peq + " w-20"} />
                  </>
                )}
                <input aria-label="Motivo" placeholder="Motivo" maxLength={120} value={x.motivo} onChange={(v) => mudar({ motivo: v.target.value })} className={peq + " min-w-40 flex-1"} />
                {podeHorario && <button type="button" onClick={() => setExc(exc.filter((_, j) => j !== i))} className="rounded-lg px-2 py-1 text-sm text-critico hover:bg-critico/5" aria-label="Remover exceção">Remover</button>}
              </div>
            );
          })}
        </fieldset>
      </Bloco>

      <BarraSalvar estado={estado} sujo={sujo || !e.id} enviando={enviando} voltar="/estudios" rotulo={e.id ? "Salvar estúdio" : "Criar estúdio"} desabilitado={!podeDados && !podeHorario} />
    </form>
  );
}

// ---------- Equipe ----------

export type ProfissionalTela = { id: string; nome: string; email: string; vinculo: string; funcoes: string[]; estudios: string[]; usuario: string; ativo: boolean };

export function EditorProfissional({ p, funcoes, estudios, usuarios, pode }: {
  p: ProfissionalTela; funcoes: { id: string; nome: string }[]; estudios: { id: string; nome: string }[]; usuarios: { email: string; nome: string }[]; pode: boolean;
}) {
  const [estado, acao, enviando] = useActionState<Estado, FormData>(acaoSalvarProfissional, {});
  const [s, setS] = useState({ ...p, todos: p.estudios.includes("TODOS"), estudios: p.estudios.filter((x) => x !== "TODOS") });
  const sujo = useSujo(JSON.stringify(s), estado);
  const alternar = (k: "funcoes" | "estudios", v: string, on: boolean) => setS({ ...s, [k]: on ? [...s[k], v] : s[k].filter((x) => x !== v) });
  return (
    <form action={acao} className="space-y-5 pb-24">
      <input type="hidden" name="id" value={p.id} />
      <input type="hidden" name="vinculo" value={s.vinculo} />
      {s.ativo && <input type="hidden" name="ativo" value="on" />}
      {s.todos && <input type="hidden" name="todos" value="on" />}
      {s.funcoes.map((x) => <input key={x} type="hidden" name="funcoes" value={x} />)}
      {!s.todos && s.estudios.map((x) => <input key={x} type="hidden" name="estudios" value={x} />)}
      <fieldset disabled={!pode} className="space-y-5">
        <Bloco titulo="Dados">
          <div className="grid gap-4 md:grid-cols-2">
            <Rotulo texto="Nome"><input name="nome" required maxLength={120} value={s.nome} onChange={(x) => setS({ ...s, nome: x.target.value })} className={campo} /></Rotulo>
            <Rotulo texto="E-mail (opcional)"><input name="email" type="email" maxLength={160} value={s.email} onChange={(x) => setS({ ...s, email: x.target.value })} className={campo} /></Rotulo>
            <div>
              <span className="mb-1.5 block text-sm font-medium text-tinta">Vínculo</span>
              <div role="radiogroup" aria-label="Vínculo" className="inline-flex rounded-lg border border-borda p-0.5">
                {[["colaborador", "Fixo (colaborador)"], ["freelancer", "Freelancer"]].map(([v, t]) => (
                  <button key={v} type="button" role="radio" aria-checked={s.vinculo === v} onClick={() => setS({ ...s, vinculo: v })}
                    className={"rounded-md px-3.5 py-2 text-sm font-medium transition " + (s.vinculo === v ? "bg-marca text-white dark:bg-online dark:text-marca" : "text-tinta-2 hover:bg-fundo")}>{t}</button>
                ))}
              </div>
            </div>
            <Rotulo texto="Usuário do hub (para receber avisos e ver a própria escala)">
              <select name="usuario" value={s.usuario} onChange={(x) => setS({ ...s, usuario: x.target.value })} className={campo}>
                <option value="">Sem usuário</option>
                {usuarios.map((u) => <option key={u.email} value={u.email}>{u.nome} · {u.email}</option>)}
              </select>
            </Rotulo>
          </div>
          <div className="mt-4 max-w-xl">
            <LinhaInterruptor titulo={s.ativo ? "Ativo(a)" : "Inativo(a)"} ajuda="Inativo não aparece para escalar nas lives; o histórico fica." ligado={s.ativo} mudar={(v) => setS({ ...s, ativo: v })} desabilitado={!pode} />
          </div>
        </Bloco>
        <Bloco titulo="Funções" subtitulo="O que a pessoa pode fazer numa live (define em que campo da escala ela aparece).">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {funcoes.map((x) => (
              <label key={x.id} className="flex items-center justify-between gap-3 rounded-xl border border-borda px-4 py-2.5 text-sm text-tinta">
                {x.nome}
                <Interruptor ligado={s.funcoes.includes(x.id)} rotulo={x.nome} onChange={(v) => alternar("funcoes", x.id, v)} desabilitado={!pode} />
              </label>
            ))}
          </div>
        </Bloco>
        <Bloco titulo="Estúdios onde atua">
          <div className="mb-3 max-w-xl">
            <LinhaInterruptor titulo="Todos os estúdios" ajuda="Inclusive os cadastrados depois." ligado={s.todos} mudar={(v) => setS({ ...s, todos: v })} desabilitado={!pode} />
          </div>
          {!s.todos && (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {estudios.map((x) => (
                <label key={x.id} className="flex items-center justify-between gap-3 rounded-xl border border-borda px-4 py-2.5 text-sm text-tinta">
                  {x.nome}
                  <Interruptor ligado={s.estudios.includes(x.id)} rotulo={x.nome} onChange={(v) => alternar("estudios", x.id, v)} desabilitado={!pode} />
                </label>
              ))}
            </div>
          )}
        </Bloco>
      </fieldset>
      <BarraSalvar estado={estado} sujo={sujo || !p.id} enviando={enviando} voltar="/estudios/equipe" rotulo={p.id ? "Salvar" : "Cadastrar"} desabilitado={!pode} />
    </form>
  );
}

// ---------- Marca ----------

export type MarcaTela = { id: string; nome: string; grupo: string; accountManager: string; frequenciaSemanal: number | null; duracaoMin: number | null; ativo: boolean; observacoes: string };

export function EditorMarca({ m, grupos, ams, sugestao, pode }: {
  m: MarcaTela; grupos: { chave: string; nome: string; segmento: string; contas: number }[]; ams: { id: string; nome: string }[]; sugestao: string; pode: boolean;
}) {
  const [estado, acao, enviando] = useActionState<Estado, FormData>(acaoSalvarMarca, {});
  const [s, setS] = useState(m);
  const sujo = useSujo(JSON.stringify(s), estado);
  const nomeGrupo = (k: string) => grupos.find((g) => g.chave === k)?.nome ?? k.split(":")[1];
  return (
    <form action={acao} className="space-y-5 pb-24">
      <input type="hidden" name="id" value={m.id} />
      {s.ativo && <input type="hidden" name="ativo" value="on" />}
      <fieldset disabled={!pode} className="space-y-5">
        <Bloco titulo="Marca">
          <div className="grid gap-4 md:grid-cols-2">
            <Rotulo texto="Nome (como aparece na agenda)"><input name="nome" required maxLength={120} value={s.nome} onChange={(x) => setS({ ...s, nome: x.target.value })} className={campo} /></Rotulo>
            <Rotulo texto="Account manager">
              <select name="accountManager" value={s.accountManager} onChange={(x) => setS({ ...s, accountManager: x.target.value })} className={campo}>
                <option value="">Sem account manager</option>
                {ams.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
              </select>
            </Rotulo>
            <Rotulo texto="Lives por semana (meta, opcional)"><input name="frequenciaSemanal" type="number" min={0} max={50} value={s.frequenciaSemanal ?? ""} onChange={(x) => setS({ ...s, frequenciaSemanal: x.target.value === "" ? null : Number(x.target.value) })} className={campo} /></Rotulo>
            <Rotulo texto="Duração padrão da live (min, opcional)"><input name="duracaoMin" type="number" min={0} max={720} step={15} value={s.duracaoMin ?? ""} onChange={(x) => setS({ ...s, duracaoMin: x.target.value === "" ? null : Number(x.target.value) })} className={campo} /></Rotulo>
          </div>
          <div className="mt-4"><Rotulo texto="Observações"><textarea name="observacoes" rows={2} maxLength={500} value={s.observacoes} onChange={(x) => setS({ ...s, observacoes: x.target.value })} className={campo} /></Rotulo></div>
          <div className="mt-4 max-w-xl">
            <LinhaInterruptor titulo={s.ativo ? "Marca ativa" : "Marca inativa"} ajuda="Inativa não aparece para agendar; as lives antigas continuam." ligado={s.ativo} mudar={(v) => setS({ ...s, ativo: v })} desabilitado={!pode} />
          </div>
        </Bloco>
        <Bloco titulo="Ligação com os resultados" subtitulo="Grupo do Cadastro de contas desta marca. É o que liga as lives da agenda às lives do TikTok e aos resultados.">
          <Rotulo texto="Shopping ou marca no Cadastro de contas">
            <select name="grupo" value={s.grupo} onChange={(x) => setS({ ...s, grupo: x.target.value })} className={campo}>
              <option value="">Sem ligação</option>
              {(["marca", "shopping"] as const).map((seg) => (
                <optgroup key={seg} label={seg === "marca" ? "Marcas" : "Shoppings"}>
                  {grupos.filter((g) => g.segmento === seg).map((g) => <option key={g.chave} value={g.chave}>{g.nome} · {g.contas} conta(s)</option>)}
                </optgroup>
              ))}
            </select>
          </Rotulo>
          {!s.grupo && sugestao && pode && (
            <p className="mt-2 text-sm text-tinta-2">Sugestão pelo nome: <button type="button" className="font-medium text-online hover:underline" onClick={() => setS({ ...s, grupo: sugestao })}>{nomeGrupo(sugestao)}</button></p>
          )}
        </Bloco>
      </fieldset>
      <BarraSalvar estado={estado} sujo={sujo || !m.id} enviando={enviando} voltar="/estudios/marcas" rotulo={m.id ? "Salvar marca" : "Cadastrar marca"} desabilitado={!pode} />
    </form>
  );
}
