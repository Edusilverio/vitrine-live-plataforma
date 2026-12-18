import Link from "next/link";
import { disponibilidade, faixa, hora, ocupa, type Bloqueio, type ItemAgenda, type Janela, type Reserva } from "@/lib/dados/agenda";
import type { Estudio, Feriado } from "@/lib/dados/estudios";
import { br, COR_BLOQUEIO, COR_LIVRE, COR_MONTAGEM, COR_RESERVA, COR_STATUS, diaCurto, diaLongo } from "./visual";

export type Contexto = {
  estudios: Estudio[]; itens: ItemAgenda[]; bloqueios: Bloqueio[]; reservas: Reserva[]; feriados: Feriado[];
  nomeMarca: (x: ItemAgenda) => string; slots: boolean; cadastrarEm: (e: Estudio) => boolean; solicitarEm: (e: Estudio) => boolean; canceladas: boolean; hoje: string;
};

const visivel = (c: Contexto) => (x: ItemAgenda) => c.canceladas || x.status !== "Cancelada";
const fmtDur = (min: number) => (min % 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}` : `${min / 60}h`);
const fimTxt = (min: number) => (min >= 1440 ? (min === 1440 ? "24:00" : `${hora(min)} (+1)`) : hora(min));

// ---------- Dia: linha do tempo por estúdio ----------

/** Janelas livres sem os trechos dos slots oferecidos (que já aparecem como cartão próprio). */
function recortar(janelas: Janela[], slots: { i: number; f: number }[], montagem: number): Janela[] {
  const out: Janela[] = [];
  for (const j of janelas) {
    let partes = [{ a: j.inicio, b: j.fim }];
    for (const s of slots) partes = partes.flatMap((p) => (s.f <= p.a || s.i >= p.b ? [p] : [{ a: p.a, b: Math.max(p.a, s.i) }, { a: Math.min(p.b, s.f), b: p.b }]).filter((q) => q.b > q.a));
    for (const p of partes) {
      const ini = p.a + montagem; // o slot oferecido não ocupa o estúdio: a montagem continua valendo
      out.push({ inicio: p.a, fim: p.b, inicioLive: ini, maxLiveMin: Math.max(0, p.b - ini), slots: 0 });
    }
  }
  return out;
}

export function VisaoDia({ c, dia }: { c: Contexto; dia: string }) {
  const disp = c.estudios.map((e) => ({ e, d: disponibilidade(e, dia, c.itens, c.bloqueios, c.feriados, c.reservas) }));
  const doDia = (e: Estudio) => c.itens.filter((x) => x.estudioId === e.id && x.data === dia && visivel(c)(x));
  // Eixo: do primeiro horário de abertura ao último fechamento (e o que houver fora dele).
  const marcas = disp.flatMap(({ e, d }) => [...(d.fechado ? [] : [d.abertura, d.fechamento]), ...doDia(e).flatMap((x) => { const f = faixa(x); return f ? [f.i - e.montagemMin, f.f] : []; })]);
  const ini = Math.max(0, Math.floor((marcas.length ? Math.min(...marcas) : 480) / 60) * 60);
  const fim = Math.min(1440 + 360, Math.ceil((marcas.length ? Math.max(...marcas) : 1440) / 60) * 60);
  const pos = (m: number) => `${((Math.max(ini, Math.min(fim, m)) - ini) / (fim - ini)) * 100}%`;
  const larg = (a: number, b: number) => `${((Math.min(fim, b) - Math.max(ini, a)) / (fim - ini)) * 100}%`;
  const horas = Array.from({ length: (fim - ini) / 60 + 1 }, (_, i) => ini + i * 60);
  const feriado = c.feriados.find((f) => f.ativo && f.data === dia);
  const passos = Math.max(1, Math.ceil(horas.length / 12));

  return (
    <section aria-label={`Agenda de ${diaLongo(dia)}`} className="rounded-2xl border border-borda bg-superficie p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-online first-letter:uppercase">{diaLongo(dia)}{dia === c.hoje && <span className="ml-2 text-sm font-medium text-tinta-3">· hoje</span>}</h2>
        {feriado && <span className="rounded-full bg-amarelo-store px-3 py-1 text-xs font-medium text-[#6b4a00]">Feriado: {feriado.descricao}</span>}
      </div>
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[820px]">
          <div className="relative ml-44 h-6 text-[11px] text-tinta-3" aria-hidden>
            {horas.map((h, i) => i % passos === 0 && <span key={h} className="num absolute -translate-x-1/2" style={{ left: pos(h) }}>{fimTxt(h).replace(" (+1)", "")}</span>)}
          </div>
          <ul className="space-y-2">
            {disp.map(({ e, d }) => {
              const itens = doDia(e);
              const bloqs = c.bloqueios.filter((b) => b.estudioId === e.id && b.data === dia);
              const podeNova = c.cadastrarEm(e), podePedir = !podeNova && c.solicitarEm(e);
              const reservas = c.reservas.filter((r) => r.estudioId === e.id && r.data === dia);
              return (
                <li key={e.id} className="flex items-stretch gap-3">
                  <div className="sticky left-0 z-10 w-41 shrink-0 bg-superficie py-1">
                    <Link href={`/agenda?v=semana&d=${dia}&e=${e.id}`} className="block truncate text-sm font-semibold text-tinta hover:text-online" title={e.nomeCompleto}>{e.nome}</Link>
                    <p className="num text-[11px] leading-4 text-tinta-3">
                      {d.semHorario ? "sem horário fixo" : d.fechado ? (d.excecao ?? "fechado") : `${hora(d.abertura)}–${fimTxt(d.fechamento)}`}
                      {c.slots && !d.fechado && <><br />{d.slotsOcupados} de {d.capacidade} slots · {d.slotsLivres} livre{d.slotsLivres === 1 ? "" : "s"}</>}
                    </p>
                  </div>
                  <div className="relative h-16 flex-1 overflow-hidden rounded-lg bg-fundo" style={{ backgroundImage: `repeating-linear-gradient(to right, var(--color-grade) 0 1px, transparent 1px ${100 / ((fim - ini) / 60)}%)` }}>
                    {d.fechado ? <div className={`absolute inset-1 flex items-center justify-center rounded-md text-xs ${COR_BLOQUEIO}`}>{d.semHorario ? "Sem horário fixo: agenda sob demanda" : `Fechado${d.excecao ? `: ${d.excecao}` : ""}`}</div> : <>
                      {d.abertura > ini && <div className="absolute inset-y-0 left-0 bg-grade/70" style={{ width: larg(ini, d.abertura) }} title="Fora do expediente" />}
                      {d.fechamento < fim && <div className="absolute inset-y-0 right-0 bg-grade/70" style={{ width: larg(d.fechamento, fim) }} title="Fora do expediente" />}
                    </>}
                    {c.slots && !d.fechado && recortar(d.janelas, itens.filter((x) => x.tipo === "SLOT").flatMap((x) => { const f = faixa(x); return f ? [f] : []; }), d.montagemMin).filter((j) => j.maxLiveMin >= 60).map((j) => {
                      const rot = `Livre ${hora(j.inicioLive!)}–${fimTxt(j.fim)} · até ${fmtDur(j.maxLiveMin)}`;
                      const cls = `absolute inset-y-2.5 flex items-center justify-center overflow-hidden rounded-md px-1 text-[11px] font-medium whitespace-nowrap ${COR_LIVRE}`;
                      const st = { left: pos(j.inicio), width: larg(j.inicio, j.fim) };
                      const qs = `estudio=${e.id}&data=${dia}&inicio=${hora(j.inicioLive!)}&fim=${hora(Math.min(j.inicioLive! + 180, j.fim))}`;
                      return podeNova || podePedir
                        ? <Link key={j.inicio} href={podeNova ? `/agenda/nova?${qs}` : `/agenda/solicitacoes/nova?${qs}`} className={cls + " transition hover:brightness-95"} style={st} title={`${rot}. Clique para ${podeNova ? "cadastrar" : "solicitar"}.`}>+ {rot}</Link>
                        : <div key={j.inicio} className={cls} style={st} title={rot}>{rot}</div>;
                    })}
                    {reservas.map((r) => { const f = faixa(r); return f && (
                      <div key={r.id} className={`absolute inset-y-1.5 overflow-hidden rounded-md px-2 py-1 text-[11px] leading-4 ${COR_RESERVA}`} style={{ left: pos(f.i), width: larg(f.i, f.f) }} title={`Pré-reserva ${r.inicio}–${r.fim}: solicitação em análise`}>
                        <span className="block truncate font-semibold">Pré-reserva</span><span className="num block truncate">{r.inicio}–{r.fim} · em análise</span>
                      </div>); })}
                    {bloqs.map((b) => { const f = faixa(b); return f && (
                      <Link key={b.id} href={`/agenda/bloqueio/${b.id}`} className={`absolute inset-y-1.5 overflow-hidden rounded-md px-2 py-1 text-[11px] leading-4 ${COR_BLOQUEIO}`} style={{ left: pos(f.i), width: larg(f.i, f.f) }} title={`Bloqueio ${b.inicio}–${b.fim}: ${b.motivo}`}>
                        <span className="block truncate font-semibold">Bloqueado</span><span className="block truncate">{b.motivo}</span>
                      </Link>); })}
                    {itens.map((x) => { const f = faixa(x); if (!f) return null; const m = x.tipo === "LIVE" && ocupa(x) ? e.montagemMin : 0; return (
                      <div key={x.id}>
                        {m > 0 && <div className={`absolute top-1 h-1.5 rounded-sm ${COR_MONTAGEM}`} style={{ left: pos(f.i - m), width: larg(f.i - m, f.i) }} title={`Montagem: ${m} min antes`} />}
                        <Link href={`/agenda/${x.id}`} className={`absolute top-3.5 bottom-1.5 overflow-hidden rounded-md px-2 py-1 text-[11px] leading-4 shadow-sm transition hover:brightness-105 ${COR_STATUS[x.status]} ${x.status === "Cancelada" ? "opacity-70" : ""}`}
                          style={{ left: pos(f.i), width: larg(f.i, f.f) }} title={`${c.nomeMarca(x)} · ${x.inicio}–${x.fim} · ${x.status}`}>
                          <span className="block truncate font-semibold">{c.nomeMarca(x)}</span>
                          <span className="num block truncate opacity-90">{x.inicio}–{x.fim} · {x.status}</span>
                        </Link>
                      </div>); })}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {!c.estudios.length && <p className="text-sm text-tinta-2">Nenhum estúdio ativo.</p>}
    </section>
  );
}

// ---------- Semana: sete colunas ----------

export function VisaoSemana({ c, dias }: { c: Contexto; dias: string[] }) {
  const nomeEst = (id: string) => c.estudios.find((e) => e.id === id)?.nome ?? "Estúdio";
  const um = c.estudios.length === 1;
  return (
    <div className="grid gap-3 md:grid-cols-7">
      {dias.map((dia) => {
        const itens = c.itens.filter((x) => x.data === dia && visivel(c)(x) && c.estudios.some((e) => e.id === x.estudioId));
        const bloqs = c.bloqueios.filter((b) => b.data === dia && c.estudios.some((e) => e.id === b.estudioId));
        const feriado = c.feriados.find((f) => f.ativo && f.data === dia);
        const livres = c.slots ? c.estudios.reduce((s, e) => s + disponibilidade(e, dia, c.itens, c.bloqueios, [], c.reservas).slotsLivres, 0) : 0;
        const lives = itens.filter((x) => x.tipo === "LIVE" && x.status !== "Cancelada").length;
        const ehHoje = dia === c.hoje;
        return (
          <section key={dia} aria-label={diaLongo(dia)} className={"flex min-h-40 flex-col rounded-2xl border bg-superficie p-2.5 " + (ehHoje ? "border-online shadow-[inset_0_2px_0_#ff7a59]" : "border-borda")}>
            <Link href={`/agenda?v=dia&d=${dia}${um ? `&e=${c.estudios[0].id}` : ""}`} className="mb-2 flex items-baseline justify-between gap-1 rounded-md px-1 hover:bg-fundo">
              <span className="text-xs font-medium tracking-wide text-tinta-3 uppercase">{diaCurto(dia)}</span>
              <span className={"num text-lg font-semibold " + (ehHoje ? "text-online" : "text-tinta")}>{dia.slice(8)}</span>
            </Link>
            {feriado && <p className="mb-1.5 truncate rounded bg-amarelo-store px-1.5 py-0.5 text-[10px] font-medium text-[#6b4a00]" title={feriado.descricao}>{feriado.descricao}</p>}
            <ul className="flex-1 space-y-1.5">
              {itens.map((x) => (
                <li key={x.id}>
                  <Link href={`/agenda/${x.id}`} className={`block rounded-md px-2 py-1.5 text-[11px] leading-4 transition hover:brightness-105 ${COR_STATUS[x.status]} ${x.status === "Cancelada" ? "opacity-70" : ""}`}>
                    <span className="num block font-semibold">{x.inicio}–{x.fim}</span>
                    <span className="block truncate font-medium">{c.nomeMarca(x)}</span>
                    {!um && <span className="block truncate opacity-85">{nomeEst(x.estudioId)}</span>}
                    <span className="block opacity-85">{x.tipo === "SLOT" ? "Slot oferecido" : x.status}</span>
                  </Link>
                </li>
              ))}
              {bloqs.map((b) => (
                <li key={b.id}>
                  <Link href={`/agenda/bloqueio/${b.id}`} className={`block rounded-md px-2 py-1.5 text-[11px] leading-4 ${COR_BLOQUEIO}`}>
                    <span className="num block font-semibold">{b.inicio}–{b.fim}</span>
                    <span className="block truncate">Bloqueado{!um ? ` · ${nomeEst(b.estudioId)}` : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="num mt-2 border-t border-grade px-1 pt-1.5 text-[11px] text-tinta-3">
              {lives} live{lives === 1 ? "" : "s"}{c.slots ? ` · ${livres} slot${livres === 1 ? "" : "s"} livre${livres === 1 ? "" : "s"}` : ""}
            </p>
          </section>
        );
      })}
    </div>
  );
}

// ---------- Lista ----------

export function VisaoLista({ c, de, ate }: { c: Contexto; de: string; ate: string }) {
  const nomeEst = (id: string) => c.estudios.find((e) => e.id === id)?.nome ?? "—";
  const itens = c.itens.filter((x) => x.data >= de && x.data <= ate && visivel(c)(x) && c.estudios.some((e) => e.id === x.estudioId));
  const equipe = (x: ItemAgenda) => [x.liveSeller, x.especialista, x.moderador, x.tecnicoAV].filter(Boolean).join(" · ") || x.equipeOriginal;
  if (!itens.length) return <div className="rounded-2xl border border-borda bg-superficie p-6 text-sm text-tinta-2">Nada na agenda de {br(de)} a {br(ate)}.</div>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-borda bg-superficie">
      <table className="w-full min-w-[860px] text-sm">
        <caption className="sr-only">Agenda de {br(de)} a {br(ate)}</caption>
        <thead className="border-b border-borda text-left text-xs text-tinta-3">
          <tr>{["Data", "Horário", "Marca", "Estúdio", "Status", "Equipe", "Account manager"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-grade">
          {itens.map((x) => (
            <tr key={x.id} className={"transition hover:bg-fundo " + (x.data === c.hoje ? "bg-realce/40" : "")}>
              <td className="num px-4 py-2.5 whitespace-nowrap text-tinta-2">{diaCurto(x.data)} {br(x.data).slice(0, 5)}</td>
              <td className="num px-4 py-2.5 whitespace-nowrap">{x.inicio}–{x.fim}</td>
              <td className="px-4 py-2.5"><Link href={`/agenda/${x.id}`} className="font-medium text-online hover:underline">{c.nomeMarca(x)}</Link>{x.tipo !== "LIVE" && <span className="ml-1.5 text-xs text-tinta-3">({x.tipo === "SLOT" ? "slot oferecido" : "compromisso"})</span>}</td>
              <td className="px-4 py-2.5 text-tinta-2">{nomeEst(x.estudioId)}</td>
              <td className="px-4 py-2.5"><span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${COR_STATUS[x.status]}`}>{x.status}</span></td>
              <td className="max-w-64 truncate px-4 py-2.5 text-tinta-2" title={equipe(x)}>{equipe(x) || "—"}</td>
              <td className="px-4 py-2.5 text-tinta-2">{x.accountManager || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Legenda({ slots }: { slots: boolean }) {
  return (
    <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-tinta-2" aria-label="Legenda">
      {["Proposta", "Planejada", "Confirmada", "Realizada", "Cancelada"].map((s) => <li key={s} className="flex items-center gap-1.5"><span className={`inline-block h-3 w-5 rounded-sm ${COR_STATUS[s]}`} />{s}</li>)}
      <li className="flex items-center gap-1.5"><span className={`inline-block h-3 w-5 rounded-sm ${COR_BLOQUEIO}`} />Bloqueio</li>
      <li className="flex items-center gap-1.5"><span className={`inline-block h-1.5 w-5 rounded-sm ${COR_MONTAGEM}`} />Montagem</li>
      <li className="flex items-center gap-1.5"><span className={`inline-block h-3 w-5 rounded-sm ${COR_RESERVA}`} />Pré-reserva (solicitação em análise)</li>
      {slots && <li className="flex items-center gap-1.5"><span className={`inline-block h-3 w-5 rounded-sm ${COR_LIVRE}`} />Horário livre</li>}
    </ul>
  );
}
