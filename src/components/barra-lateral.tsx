"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  IconeAlvo, IconeCaixa, IconeCalendario, IconeClientes, IconeCreators, IconeFechar, IconeFunil, IconeLive, IconeLivro, IconeLoja, IconeOlho, IconePredio, IconeRelogio, IconeSeta, IconeUsuarios, IconeVisao,
} from "./icones";

type Item = { href: string; rotulo: string; icone: React.ReactNode; emBreve?: boolean; semPeriodo?: boolean; exige?: "lojas" | "contas" | "usuarios" | "kpis" | "estudios" | "agenda" | "solicitacoes" | "poslive" | "painel" | "alertas" | "performance" };
type Secao = { id: string; titulo: string; itens: Item[] };

// Seções do menu. Para crescer o sistema, basta acrescentar seções aqui (cada uma abre e fecha).
const SECOES: Secao[] = [
  {
    id: "macro",
    titulo: "Visão macro",
    itens: [
      { href: "/", rotulo: "Visão geral", icone: <IconeVisao /> },
      { href: "/vendas", rotulo: "Vendas e conversão", icone: <IconeFunil /> },
      { href: "/audiencia", rotulo: "Audiência", icone: <IconeOlho /> },
      { href: "/operacao", rotulo: "Eficiência operacional", icone: <IconeRelogio /> },
      { href: "/carteira", rotulo: "Carteira de contas", icone: <IconePredio /> },
    ],
  },
  {
    id: "detalhe",
    titulo: "Detalhamento",
    itens: [
      { href: "/creators", rotulo: "Creators", icone: <IconeCreators /> },
      { href: "/lives", rotulo: "Lives", icone: <IconeLive /> },
      { href: "/lojas", rotulo: "Lojas", icone: <IconeLoja />, exige: "lojas" },
    ],
  },
  {
    id: "live",
    titulo: "Painel da LIVE",
    itens: [
      { href: "/trafego", rotulo: "Tráfego e anúncios", icone: <IconeAlvo /> },
      { href: "/produtos", rotulo: "Produtos", icone: <IconeCaixa /> },
    ],
  },
  {
    id: "operacao",
    titulo: "Operação",
    itens: [
      { href: "/agenda/painel", rotulo: "Painel da operação", icone: <IconeVisao />, semPeriodo: true, exige: "painel" },
      { href: "/agenda", rotulo: "Agenda", icone: <IconeCalendario />, semPeriodo: true, exige: "agenda" },
      { href: "/agenda/alertas", rotulo: "Alertas operacionais", icone: <IconeRelogio />, semPeriodo: true, exige: "alertas" },
      { href: "/agenda/solicitacoes", rotulo: "Solicitações", icone: <IconeRelogio />, semPeriodo: true, exige: "solicitacoes" },
      { href: "/agenda/poslive", rotulo: "Pós-live", icone: <IconeLivro />, semPeriodo: true, exige: "poslive" },
      { href: "/agenda/tiktok", rotulo: "Agenda × TikTok", icone: <IconeAlvo />, semPeriodo: true, exige: "agenda" },
      { href: "/agenda/performance", rotulo: "Performance operacional", icone: <IconeFunil />, semPeriodo: true, exige: "performance" },
      { href: "/estudios", rotulo: "Estúdios e equipe", icone: <IconeLive />, semPeriodo: true, exige: "estudios" },
    ],
  },
  { id: "ref", titulo: "Referência", itens: [{ href: "/kpis", rotulo: "Catálogo de KPIs", icone: <IconeLivro />, semPeriodo: true, exige: "kpis" }] },
  {
    id: "admin",
    titulo: "Administração",
    itens: [
      { href: "/usuarios", rotulo: "Usuários e acessos", icone: <IconeUsuarios />, semPeriodo: true, exige: "usuarios" },
      { href: "/contas", rotulo: "Cadastro de contas", icone: <IconeLoja />, semPeriodo: true, exige: "contas" },
    ],
  },
  { id: "breve", titulo: "Em breve", itens: [{ href: "#", rotulo: "Visões de cliente", icone: <IconeClientes />, emBreve: true }] },
];

const CHAVE = "vl:menu-fechadas";

export function BarraLateral({ podeGerenciar = false, podeContas = false, verLojas = true, verKpis = true, verEstudios = false, verAgenda = false, verSolicitacoes = false, verPosLive = false, verPainel = false, verAlertas = false, verPerformance = false }: { podeGerenciar?: boolean; podeContas?: boolean; verLojas?: boolean; verKpis?: boolean; verEstudios?: boolean; verAgenda?: boolean; verSolicitacoes?: boolean; verPosLive?: boolean; verPainel?: boolean; verAlertas?: boolean; verPerformance?: boolean }) {
  const caminho = usePathname();
  const sp = useSearchParams();
  const [fechadas, setFechadas] = useState<string[]>([]);
  const [gaveta, setGaveta] = useState(false); // menu no celular

  useEffect(() => {
    const abrir = () => setGaveta(true);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setGaveta(false);
    window.addEventListener("vl:abrir-menu", abrir);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("vl:abrir-menu", abrir); window.removeEventListener("keydown", esc); };
  }, []);
  // Fecha a gaveta ao navegar.
  useEffect(() => setGaveta(false), [caminho, sp]);
  // Trava a rolagem da página com a gaveta aberta.
  useEffect(() => {
    document.body.style.overflow = gaveta ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [gaveta]);

  // Lembra quais seções a pessoa fechou (neste navegador).
  useEffect(() => {
    try { setFechadas(JSON.parse(localStorage.getItem(CHAVE) ?? "[]")); } catch {}
  }, []);
  function alternar(id: string) {
    setFechadas((atual) => {
      const nova = atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id];
      try { localStorage.setItem(CHAVE, JSON.stringify(nova)); } catch {}
      return nova;
    });
  }

  // Leva o período escolhido de uma página para outra.
  const periodo = new URLSearchParams();
  for (const k of ["p", "de", "ate", "seg"]) { const v = sp.get(k); if (v) periodo.set(k, v); }
  const qs = periodo.toString() ? `?${periodo}` : "";
  // Item ativo = o de caminho mais longo que casa (Agenda × TikTok não acende também a Agenda).
  const casa = (h: string) => (h === "/" ? caminho === "/" : caminho === h || caminho.startsWith(h + "/"));
  const maisLongo = SECOES.flatMap((s) => s.itens).filter((i) => casa(i.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const ativo = (i: Item) => !i.emBreve && i.href === maisLongo;
  const liberado = (i: Item) => !i.exige || (i.exige === "lojas" ? verLojas : i.exige === "contas" ? podeContas : i.exige === "kpis" ? verKpis : i.exige === "estudios" ? verEstudios : i.exige === "agenda" ? verAgenda : i.exige === "solicitacoes" ? verAgenda && verSolicitacoes : i.exige === "poslive" ? verAgenda && verPosLive : i.exige === "painel" ? verAgenda && verPainel : i.exige === "alertas" ? verAgenda && verAlertas : i.exige === "performance" ? verAgenda && verPerformance : podeGerenciar);
  const secoes = SECOES.map((s) => ({ ...s, itens: s.itens.filter(liberado) })).filter((s) => s.itens.length);

  const conteudo = (
    <>
        <nav className="flex-1 space-y-3" aria-label="Menu principal">
          {secoes.map((s) => {
            const aberta = !fechadas.includes(s.id);
            const temAtivo = s.itens.some(ativo);
            return (
              <div key={s.id}>
                <button
                  type="button"
                  onClick={() => alternar(s.id)}
                  aria-expanded={aberta}
                  aria-controls={`menu-${s.id}`}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-medium tracking-[0.16em] text-tinta-3 uppercase transition hover:bg-fundo hover:text-tinta-2"
                >
                  <span className="flex items-center gap-2">
                    {s.titulo}
                    {!aberta && temAtivo && <span className="size-1.5 rounded-full bg-livestream-600" aria-label="(página atual nesta seção)" />}
                  </span>
                  <IconeSeta className={"size-4 transition-transform " + (aberta ? "" : "-rotate-90")} />
                </button>
                {aberta && (
                  <ul id={`menu-${s.id}`} className="mt-1 space-y-0.5">
                    {s.itens.map((i) =>
                      i.emBreve ? (
                        <li key={i.rotulo}>
                          <span className="flex cursor-default items-center gap-3 rounded-lg px-3 py-2 text-[15px] text-tinta-3" title="Próximas versões">
                            {i.icone} {i.rotulo}
                          </span>
                        </li>
                      ) : (
                        <li key={i.href}>
                          <Link
                            href={i.href + (i.semPeriodo ? "" : qs)}
                            aria-current={ativo(i) ? "page" : undefined}
                            className={
                              "flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium transition " +
                              (ativo(i) ? "bg-realce text-online ring-1 ring-online/25" : "text-tinta hover:bg-fundo")
                            }
                          >
                            {i.icone} {i.rotulo}
                          </Link>
                        </li>
                      ),
                    )}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>
        <div className="mt-4 px-3 text-xs leading-relaxed text-tinta-3">
          <div className="font-medium text-tinta-2">Vitrine Live Plataforma</div>
          <div>Versão 2.1 · pós-live e comentários</div>
        </div>
    </>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-borda bg-superficie md:block">
        <div className="sticky top-16 flex h-[calc(100vh-4rem)] flex-col overflow-y-auto px-3 py-5">{conteudo}</div>
      </aside>
      {gaveta && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-tinta/40 dark:bg-black/60" onClick={() => setGaveta(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col overflow-y-auto bg-superficie px-3 pt-3 pb-5 shadow-xl">
            <div className="mb-2 flex justify-end">
              <button type="button" onClick={() => setGaveta(false)} className="rounded-lg p-2 text-tinta-2 hover:bg-fundo" aria-label="Fechar menu">
                <IconeFechar className="size-5" />
              </button>
            </div>
            {conteudo}
          </div>
        </div>
      )}
    </>
  );
}
