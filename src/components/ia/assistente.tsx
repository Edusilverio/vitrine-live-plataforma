"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PERIODOS, PRESETS } from "@/lib/ia/presets";
import { Markdown } from "./markdown";

// Botão flutuante + painel lateral direito (padrão dos assistentes de IA de navegador).
// Em cima: modelos de relatório e período; no meio: o relatório (ou o andamento); embaixo: caixa de texto para nuances
// e ajustes. Relatórios ficam salvos (histórico) e cada ajuste reescreve o mesmo relatório.

type Limites = { relatoriosDia: number; orcamentoMesUSD: number };
type Uso = { mesUSD: number; relatoriosMes: number; hoje: number };
type Item = { id: string; titulo: string; periodo: string; atualizadoEm: string; preset: string };
type Etapa = { t: "etapa"; texto: string } | { t: "consulta"; motivo: string; sql: string; linhas?: number; mb?: number; erro?: string };
type Atual = { id: string; titulo: string; conteudo: string; periodo: string; preset: string; consultas?: string[]; avisos?: string[]; revisao?: string };

const somar = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
function periodo(id: string, hoje: string): [string, string] {
  const ontem = somar(hoje, -1);
  if (id === "7d") return [somar(ontem, -6), ontem];
  if (id === "28d") return [somar(ontem, -27), ontem];
  const primeiro = hoje.slice(0, 8) + "01";
  if (id === "mes") return [primeiro, ontem < primeiro ? primeiro : ontem];
  const fimAnt = somar(hoje.slice(0, 8) + "01", -1);
  return [fimAnt.slice(0, 8) + "01", fimAnt];
}
const br = (d: string) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "";
const brPer = (p: string) => { const [a, b] = p.split("|"); return a && b ? `${br(a)} a ${br(b)}` : ""; };
const usd = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function IconeIA({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M12 3.5 13.8 9a2 2 0 0 0 1.3 1.3l5.4 1.7-5.4 1.8a2 2 0 0 0-1.3 1.3L12 20.5l-1.8-5.4a2 2 0 0 0-1.3-1.3L3.5 12l5.4-1.7A2 2 0 0 0 10.2 9z" />
      <path d="M19 3v3M17.5 4.5h3" />
    </svg>
  );
}

export function AssistenteIA() {
  const [aberto, setAberto] = useState(false);
  const [largo, setLargo] = useState(false);
  const [hoje, setHoje] = useState("");
  const [modelos, setModelos] = useState<string[]>([]);
  const [modelo, setModelo] = useState("");
  const [preset, setPreset] = useState("resumo");
  const [per, setPer] = useState("28d");
  const [de, setDe] = useState(""), [ate, setAte] = useState("");
  const [texto, setTexto] = useState("");
  const [anexos, setAnexos] = useState<{ nome: string; tipo: string; dados: string; kb: number }[]>([]);
  const arquivo = useRef<HTMLInputElement>(null);
  const [rodando, setRodando] = useState(false);
  const [etapas, setEtapas] = useState<Etapa[]>([]);
  const [erro, setErro] = useState("");
  const [atual, setAtual] = useState<Atual | null>(null);
  const [lista, setLista] = useState<Item[]>([]);
  const [verLista, setVerLista] = useState(false);
  const [uso, setUso] = useState<Uso | null>(null);
  const [lim, setLim] = useState<Limites | null>(null);
  const corpo = useRef<HTMLDivElement>(null);
  const parar = useRef<AbortController | null>(null);

  const carregar = useCallback(async () => {
    const r = await fetch("/api/ia", { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    setLista(j.lista); setUso(j.uso); setLim(j.limites); setModelos(j.modelos); setHoje(j.hoje);
    setModelo((m) => m || j.modelos[0]);
  }, []);

  useEffect(() => {
    const s = localStorage.getItem("vl-ia");
    if (s) try { const j = JSON.parse(s); setAberto(!!j.aberto); setLargo(!!j.largo); } catch {}
  }, []);
  useEffect(() => { localStorage.setItem("vl-ia", JSON.stringify({ aberto, largo })); if (aberto) carregar(); }, [aberto, largo, carregar]);
  useEffect(() => { if (hoje && per !== "custom") { const [a, b] = periodo(per, hoje); setDe(a); setAte(b); } }, [per, hoje]);
  useEffect(() => { corpo.current?.scrollTo({ top: rodando ? corpo.current.scrollHeight : 0 }); }, [etapas, rodando]);

  async function abrir(id: string) {
    setVerLista(false); setErro("");
    const r = await fetch(`/api/ia?id=${encodeURIComponent(id)}`, { cache: "no-store" });
    if (r.ok) setAtual((await r.json()).relatorio);
  }
  async function apagar(id: string) {
    if (!confirm("Apagar este relatório?")) return;
    await fetch(`/api/ia?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (atual?.id === id) setAtual(null);
    carregar();
  }

  async function gerar() {
    if (rodando) return;
    setErro(""); setEtapas([]); setRodando(true);
    const ctrl = new AbortController(); parar.current = ctrl;
    const pedido = atual ? { id: atual.id, texto, modelo, anexos } : { preset, de, ate, texto, modelo, anexos };
    try {
      const r = await fetch("/api/ia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pedido), signal: ctrl.signal });
      if (!r.ok || !r.body) { const j = await r.json().catch(() => ({})); setErro(j.erro ?? "Não deu para gerar o relatório."); return; }
      const leitor = r.body.getReader(); const dec = new TextDecoder(); let resto = "";
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) break;
        resto += dec.decode(value, { stream: true });
        const linhas = resto.split("\n"); resto = linhas.pop() ?? "";
        for (const l of linhas) {
          if (!l.trim()) continue;
          const e = JSON.parse(l);
          if (e.t === "fim") { setAtual({ id: e.id, titulo: e.titulo, conteudo: e.conteudo, avisos: e.avisos, revisao: e.revisao, periodo: atual?.periodo ?? `${de}|${ate}`, preset: atual?.preset ?? preset }); setTexto(""); setAnexos([]); }
          else if (e.t === "erro") setErro(e.texto);
          else setEtapas((x) => [...x, e]);
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setErro("A conexão caiu antes do fim. Tente de novo.");
    } finally {
      setRodando(false); parar.current = null; carregar();
    }
  }

  async function anexar(lista: FileList | null) {
    if (!lista) return;
    setErro("");
    const novos = await Promise.all([...lista].map((f) => new Promise<{ nome: string; tipo: string; dados: string; kb: number }>((ok) => {
      const r = new FileReader();
      r.onload = () => ok({ nome: f.name, tipo: f.type || (/\.eml$/i.test(f.name) ? "message/rfc822" : "text/plain"), dados: String(r.result).split(",")[1] ?? "", kb: Math.round(f.size / 1024) });
      r.readAsDataURL(f);
    })));
    setAnexos((a) => {
      const todos = [...a, ...novos].slice(0, 5);
      if (todos.reduce((t, x) => t + x.kb, 0) > 8000) { setErro("Os anexos passam de 8 MB juntos."); return a; }
      return todos;
    });
    if (arquivo.current) arquivo.current.value = "";
  }

  function baixar() {
    if (!atual) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([atual.conteudo], { type: "text/markdown;charset=utf-8" }));
    a.download = `${atual.titulo.replace(/[^\p{L}\p{N} -]/gu, "").trim() || "relatorio"}.md`;
    a.click(); URL.revokeObjectURL(a.href);
  }

  const p = PRESETS.find((x) => x.id === preset)!;
  const bloqueado = !!lim && !!uso && (uso.hoje >= lim.relatoriosDia || uso.mesUSD >= lim.orcamentoMesUSD);
  const podeEnviar = !rodando && !bloqueado && (atual ? !!texto.trim() || anexos.length > 0 : !!de && !!ate && de <= ate && ((preset !== "livre" && preset !== "projeto") || !!texto.trim() || anexos.length > 0));

  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} title="Relatórios com IA"
        className="fixed right-5 bottom-5 z-40 flex size-14 items-center justify-center rounded-full bg-marca text-livestream shadow-lg ring-1 ring-black/5 transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-online print:hidden">
        <IconeIA className="size-6" />
        <span className="sr-only">Abrir relatórios com IA</span>
      </button>
    );
  }

  const chip = (ativo: boolean) => "rounded-full px-2.5 py-1 text-xs transition " + (ativo ? "bg-realce font-medium text-online ring-1 ring-online/25" : "text-tinta-2 ring-1 ring-borda hover:bg-fundo");

  return (
    <aside aria-label="Relatórios com IA"
      className={"fixed top-0 right-0 z-50 flex h-dvh w-full flex-col border-l border-borda bg-superficie shadow-2xl print:hidden " + (largo ? "sm:w-[min(980px,70vw)]" : "sm:w-[460px]")}>
      <header className="flex items-center gap-2 border-b border-borda px-4 py-3">
        <span className="flex size-8 items-center justify-center rounded-full bg-marca text-livestream"><IconeIA className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-tinta">Relatórios com IA</p>
          <p className="truncate text-[11px] text-tinta-3">Gemini · só leitura · TikTok Shop</p>
        </div>
        <button type="button" onClick={() => setVerLista((v) => !v)} className={chip(verLista)}>Histórico</button>
        {atual && <button type="button" onClick={() => { setAtual(null); setEtapas([]); setErro(""); setVerLista(false); }} className={chip(false)}>Novo</button>}
        <button type="button" onClick={() => setLargo((v) => !v)} title={largo ? "Estreitar" : "Alargar"} className="hidden rounded-lg p-1.5 text-tinta-2 hover:bg-fundo sm:block">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>{largo ? <path d="m14 6 6 6-6 6M4 12h16" /> : <path d="m10 6-6 6 6 6M4 12h16" />}</svg>
        </button>
        <button type="button" onClick={() => { parar.current?.abort(); setAberto(false); }} title="Fechar" className="rounded-lg p-1.5 text-tinta-2 hover:bg-fundo">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </header>

      <p role="note" className="flex gap-2 border-b border-alerta/20 bg-alerta/5 px-4 py-2 text-[11px] leading-snug text-tinta-2">
        <span aria-hidden className="text-alerta">⚠</span>
        <span><b className="font-semibold text-tinta">Função em teste.</b> O relatório é escrito por IA a partir dos dados do BigQuery e pode conter erros de leitura. Confira os números nas consultas e nos painéis antes de compartilhar.</span>
      </p>
      <div ref={corpo} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {verLista ? (
          <div>
            <p className="mb-2 text-xs font-medium tracking-wide text-tinta-3 uppercase">Seus relatórios</p>
            {!lista.length && <p className="text-sm text-tinta-3">Nenhum relatório ainda.</p>}
            <ul className="divide-y divide-borda">
              {lista.map((r) => (
                <li key={r.id} className="flex items-center gap-2 py-2">
                  <button type="button" onClick={() => abrir(r.id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm text-tinta">{r.titulo}</span>
                    <span className="text-xs text-tinta-3">{brPer(r.periodo)} · {new Date(r.atualizadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
                  </button>
                  <button type="button" onClick={() => apagar(r.id)} className="rounded px-1.5 text-xs text-tinta-3 hover:text-critico">Apagar</button>
                </li>
              ))}
            </ul>
          </div>
        ) : atual && !rodando ? (
          <article>
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-tinta-3">{brPer(atual.periodo)}</span>
              <span className="flex-1" />
              <button type="button" onClick={() => navigator.clipboard.writeText(atual.conteudo)} className={chip(false)}>Copiar</button>
              <button type="button" onClick={baixar} className={chip(false)}>Baixar .md</button>
              <a href={`/ia/${encodeURIComponent(atual.id)}`} target="_blank" rel="noopener" className={chip(false)}>Abrir / PDF</a>
              <a href={`/api/ia/pptx?id=${encodeURIComponent(atual.id)}`} className={chip(false)}>PowerPoint</a>
              <a href={`/api/ia/pptx?id=${encodeURIComponent(atual.id)}&destino=slides`} target="_blank" rel="noopener" className={chip(false)}>Google Apresentações</a>
            </div>
            {atual.avisos?.length ? (
              <details className="mb-3 rounded-lg border border-alerta/40 bg-alerta/5 px-3 py-2 text-xs text-tinta-2 print:hidden">
                <summary className="cursor-pointer font-medium text-alerta">Conferência automática: {atual.avisos.length} ponto(s) para revisar antes de enviar</summary>
                <ul className="mt-2 list-disc space-y-1 pl-4">{atual.avisos.map((a, i) => <li key={i} className="whitespace-pre-wrap">{a}</li>)}</ul>
                {atual.revisao ? <p className="mt-2 text-tinta-3">{atual.revisao}</p> : null}
              </details>
            ) : null}
            <Markdown texto={atual.conteudo} />
          </article>
        ) : (
          <div className="space-y-5">
            {!rodando && (
              <>
                <section>
                  <p className="mb-2 text-xs font-medium tracking-wide text-tinta-3 uppercase">Relatórios básicos</p>
                  <div className="flex flex-wrap gap-1.5">{PRESETS.filter((x) => x.nivel === "basico").map((x) => <button key={x.id} type="button" onClick={() => setPreset(x.id)} className={chip(preset === x.id)}>{x.nome}</button>)}</div>
                  <p className="mt-3 mb-2 text-xs font-medium tracking-wide text-tinta-3 uppercase">Relatórios avançados</p>
                  <div className="flex flex-wrap gap-1.5">{PRESETS.filter((x) => x.nivel === "avancado").map((x) => <button key={x.id} type="button" onClick={() => setPreset(x.id)} className={chip(preset === x.id)}>{x.nome}</button>)}</div>
                  {p.pedido && <p className="mt-2 text-xs leading-relaxed text-tinta-3">{p.pedido}</p>}
                </section>
                <section>
                  <p className="mb-2 text-xs font-medium tracking-wide text-tinta-3 uppercase">Período</p>
                  <div className="flex flex-wrap gap-1.5">{PERIODOS.map((x) => <button key={x.id} type="button" onClick={() => setPer(x.id)} className={chip(per === x.id)}>{x.nome}</button>)}</div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-tinta-2">
                    <input type="date" value={de} max={ate || undefined} onChange={(e) => { setPer("custom"); setDe(e.target.value); }} className="rounded-md border border-borda bg-superficie px-2 py-1" aria-label="De" />
                    <span>a</span>
                    <input type="date" value={ate} min={de || undefined} onChange={(e) => { setPer("custom"); setAte(e.target.value); }} className="rounded-md border border-borda bg-superficie px-2 py-1" aria-label="Até" />
                  </div>
                </section>
                {modelos.length > 1 && (
                  <section className="flex items-center gap-2 text-xs text-tinta-2">
                    <label htmlFor="ia-modelo">Modelo</label>
                    <select id="ia-modelo" value={modelo} onChange={(e) => setModelo(e.target.value)} className="rounded-md border border-borda bg-superficie px-2 py-1">
                      {modelos.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </section>
                )}
              </>
            )}
            {(rodando || etapas.length > 0) && (
              <section aria-live="polite">
                <p className="mb-2 text-xs font-medium tracking-wide text-tinta-3 uppercase">Andamento</p>
                <ol className="space-y-1.5 text-sm">
                  {etapas.map((e, i) => e.t === "etapa" ? (
                    <li key={i} className="text-tinta-3">{e.texto}</li>
                  ) : (
                    <li key={i}>
                      <details className="rounded-lg border border-borda px-2.5 py-1.5">
                        <summary className="cursor-pointer text-tinta">
                          <span className={e.erro ? "text-alerta" : "text-bom"}>{e.erro ? "⚠" : "✓"}</span> {e.motivo}
                          <span className="num ml-1 text-xs text-tinta-3">{e.erro ? "(erro, corrigindo)" : `${e.linhas} linha${e.linhas === 1 ? "" : "s"} · ${(e.mb ?? 0).toFixed(1)} MB`}</span>
                        </summary>
                        <pre className="mt-1.5 overflow-x-auto text-[11px] whitespace-pre-wrap text-tinta-2">{e.sql}</pre>
                        {e.erro && <p className="mt-1 text-xs text-alerta">{e.erro}</p>}
                      </details>
                    </li>
                  ))}
                  {rodando && <li className="flex items-center gap-2 text-tinta-3"><span className="size-2 animate-pulse rounded-full bg-online" />trabalhando…</li>}
                </ol>
              </section>
            )}
          </div>
        )}
        {erro && <p role="alert" className="mt-4 rounded-lg border border-critico/30 bg-critico/5 px-3 py-2 text-sm text-critico">⚠ {erro}</p>}
      </div>

      <footer className="border-t border-borda px-4 pt-3 pb-3">
        {anexos.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-1.5">
            {anexos.map((a, i) => (
              <li key={i} className="flex items-center gap-1 rounded-full bg-fundo px-2.5 py-1 text-xs text-tinta-2 ring-1 ring-borda">
                <span className="max-w-44 truncate" title={a.nome}>{a.nome}</span><span className="num text-tinta-3">{a.kb} KB</span>
                <button type="button" onClick={() => setAnexos((x) => x.filter((_, j) => j !== i))} aria-label={`Tirar ${a.nome}`} className="ml-0.5 text-tinta-3 hover:text-critico">×</button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={(e) => { e.preventDefault(); if (podeEnviar) gerar(); }} className="flex items-end gap-2">
          <input ref={arquivo} type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.txt,.csv,.md,.json,.eml" onChange={(e) => anexar(e.target.files)} />
          <button type="button" onClick={() => arquivo.current?.click()} disabled={rodando || anexos.length >= 5} title="Anexar arquivos (e-mail, exemplo de relatório, PDF, imagem, planilha XLSX ou CSV)"
            className="rounded-xl border border-borda p-2.5 text-tinta-2 hover:bg-fundo disabled:opacity-40">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden><path d="m20.5 11.5-8.2 8.2a5.3 5.3 0 0 1-7.5-7.5l8.6-8.6a3.5 3.5 0 0 1 5 5l-8.6 8.6a1.8 1.8 0 0 1-2.5-2.5l7.9-7.9" /></svg>
            <span className="sr-only">Anexar</span>
          </button>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={20000}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (podeEnviar) gerar(); } }}
            placeholder={atual ? "Peça um ajuste: mais detalhe, outro recorte, outro gráfico…" : preset === "livre" || preset === "projeto" ? "Descreva o relatório ou cole aqui o e-mail com o pedido. Anexe exemplos no clipe…" : "Nuances (opcional): só NorteShopping, foco em horários… Cole e-mails ou anexe exemplos no clipe."}
            className="max-h-64 min-h-[2.75rem] flex-1 resize-y [field-sizing:content] rounded-xl border border-borda bg-fundo px-3 py-2 text-sm text-tinta placeholder:text-tinta-3 focus:outline-2 focus:outline-online/40" />
          {rodando ? (
            <button type="button" onClick={() => parar.current?.abort()} className="rounded-xl border border-borda px-3 py-2 text-sm text-tinta-2">Parar</button>
          ) : (
            <button type="submit" disabled={!podeEnviar} className="rounded-xl bg-marca px-3.5 py-2 text-sm font-medium text-livestream disabled:opacity-40">{atual ? "Ajustar" : "Gerar"}</button>
          )}
        </form>
        {uso && lim && (
          <p className={"num mt-2 text-[11px] " + (bloqueado ? "text-critico" : "text-tinta-3")}>
            Hoje {uso.hoje} de {lim.relatoriosDia} relatórios · mês US$ {usd(uso.mesUSD)} de US$ {usd(lim.orcamentoMesUSD)} (estimativa)
          </p>
        )}
      </footer>
    </aside>
  );
}
