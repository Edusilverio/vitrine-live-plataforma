import { fmt, variacao, type Formato } from "@/lib/formato";
import type { ItemKpi } from "@/lib/kpi";
import { attrKpi } from "@/lib/exportar";
import { BotoesExportar } from "./botoes-exportar";

export function Cartao({ titulo, subtitulo, acao, children, className = "" }: {
  titulo?: React.ReactNode; subtitulo?: React.ReactNode; acao?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={"rounded-2xl border border-borda bg-superficie p-5 lg:p-6 " + className}>
      {(titulo || acao) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {titulo && <h2 className="text-lg font-semibold text-online">{titulo}</h2>}
            {subtitulo && <p className="mt-0.5 text-sm text-tinta-2">{subtitulo}</p>}
          </div>
          {acao}
        </div>
      )}
      {children}
    </section>
  );
}

export function CabecalhoPagina({ titulo, subtitulo, direita, exportar = true }: {
  titulo: string; subtitulo?: React.ReactNode; direita?: React.ReactNode;
  /** Botões de exportação (xlsx, Google Sheets, PDF). */
  exportar?: boolean;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] leading-tight font-semibold text-online">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-tinta-2">{subtitulo}</p>}
      </div>
      {(direita || exportar) && (
        <div className="flex flex-wrap items-center gap-3">
          {direita}
          {exportar && <BotoesExportar />}
        </div>
      )}
    </div>
  );
}

/** Variação contra o período anterior: seta + texto (nunca só cor). */
export function Variacao({ atual, anterior, melhor = "maior", compacta = false }: {
  atual: number | null; anterior: number | null; melhor?: "maior" | "menor" | "neutro"; compacta?: boolean;
}) {
  const v = variacao(atual, anterior);
  if (v === null) return <span className="text-xs text-tinta-3">{compacta ? "–" : "sem base de comparação"}</span>;
  const sobe = v > 0.0005, desce = v < -0.0005;
  const bom = melhor === "neutro" ? null : melhor === "maior" ? sobe : desce;
  const ruim = melhor === "neutro" ? null : melhor === "maior" ? desce : sobe;
  const cor = bom ? "text-bom" : ruim ? "text-critico" : "text-tinta-2";
  const seta = sobe ? "▲" : desce ? "▼" : "■";
  const txt = (v > 0 ? "+" : "") + fmt(v, "pct");
  return (
    <span className={"num inline-flex items-center gap-1 text-xs font-medium " + cor}>
      <span aria-hidden className="text-[9px]">{seta}</span>
      {txt}
      {!compacta && <span className="font-normal text-tinta-3">vs. anterior</span>}
    </span>
  );
}

export function CartaoKpi({ rotulo, valor, formato, anterior, melhor, rodape, destaque = false, ajuda }: {
  rotulo: string; valor: number | null; formato: Formato; anterior?: number | null; melhor?: "maior" | "menor" | "neutro";
  rodape?: React.ReactNode; destaque?: boolean; ajuda?: string;
}) {
  return (
    <div {...attrKpi({ rotulo, valor, anterior, formato })} className={"flex flex-col rounded-2xl border p-5 " + (destaque ? "border-marca bg-marca text-white" : "border-borda bg-superficie")}>
      <div className={"flex items-center gap-1.5 text-sm " + (destaque ? "text-baby/85" : "text-tinta-2")} title={ajuda}>
        {rotulo}
        {ajuda && <span aria-hidden className={"cursor-help text-[11px] " + (destaque ? "text-baby/60" : "text-tinta-3")}>ⓘ</span>}
      </div>
      <div className={"num mt-2 text-[32px] leading-none font-semibold tracking-tight " + (destaque ? "text-livestream" : "text-online")}>
        {fmt(valor, formato)}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {anterior !== undefined && (
          destaque ? <VariacaoDestaque atual={valor} anterior={anterior} /> : <Variacao atual={valor} anterior={anterior} melhor={melhor} />
        )}
        {rodape && <span className={destaque ? "text-baby/70" : "text-tinta-3"}>{rodape}</span>}
      </div>
    </div>
  );
}

function VariacaoDestaque({ atual, anterior }: { atual: number | null; anterior: number | null }) {
  const v = variacao(atual, anterior);
  if (v === null) return <span className="text-baby/70">sem base de comparação</span>;
  return (
    <span className="num inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 font-medium text-white">
      <span aria-hidden className="text-[9px]">{v > 0 ? "▲" : v < 0 ? "▼" : "■"}</span>
      {(v > 0 ? "+" : "") + fmt(v, "pct")}
    </span>
  );
}

export function MiniKpi({ rotulo, valor, formato, anterior, melhor, ajuda }: {
  rotulo: string; valor: number | null; formato: Formato; anterior?: number | null; melhor?: "maior" | "menor" | "neutro"; ajuda?: string;
}) {
  return (
    <div {...attrKpi({ rotulo, valor, anterior, formato })} className="rounded-xl border border-borda bg-superficie px-4 py-3" title={ajuda}>
      <div className="truncate text-xs text-tinta-2">{rotulo}</div>
      <div className="num mt-1 text-xl font-semibold text-tinta">{fmt(valor, formato)}</div>
      {anterior !== undefined && <div className="mt-0.5"><Variacao atual={valor} anterior={anterior} melhor={melhor} compacta /></div>}
    </div>
  );
}

export function Aviso({ children, tom = "info" }: { children: React.ReactNode; tom?: "info" | "alerta" }) {
  return (
    <div className={"flex gap-2.5 rounded-xl px-4 py-3 text-sm " + (tom === "alerta" ? "bg-amarelo-store text-[#6b4a00] dark:bg-[#3a2c0a] dark:text-amarelo-friend" : "bg-realce text-online")}>
      <span aria-hidden className="font-semibold">{tom === "alerta" ? "!" : "i"}</span>
      <div>{children}</div>
    </div>
  );
}

/**
 * Bloco de KPIs relacionados num cartão só, separados por linhas finas (menos caixas e bordas).
 * A comparação ("vs. período anterior") é informada uma vez no cabeçalho da página.
 */
export function PainelKpis({ titulo, subtitulo, itens, colunas = 4, acao }: {
  titulo?: React.ReactNode; subtitulo?: React.ReactNode; itens: ItemKpi[]; colunas?: 2 | 3 | 4 | 5; acao?: React.ReactNode;
}) {
  const grade = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 xl:grid-cols-4", 5: "sm:grid-cols-3 xl:grid-cols-5" }[colunas];
  return (
    <Cartao titulo={titulo} subtitulo={subtitulo} acao={acao}>
      {/* 2 colunas: no celular empilha (valores em R$ grandes não cabem em meia tela). */}
      <div className={"grid gap-px overflow-hidden rounded-xl bg-grade " + (colunas === 2 ? "grid-cols-1 " : "grid-cols-2 ") + grade}>
        {itens.map((k) => (
          <div key={k.id} {...attrKpi({ rotulo: k.rotulo, valor: k.valor, anterior: k.semComparacao ? null : k.anterior, formato: k.formato })} className="bg-superficie px-4 py-4">
            <div className="flex items-start gap-1.5 text-sm leading-snug text-tinta-2" title={k.ajuda}>
              <span>{k.rotulo}</span>
              <span aria-hidden className="cursor-help text-[11px] text-tinta-3">ⓘ</span>
            </div>
            <div className="num mt-1.5 text-2xl leading-tight font-semibold text-online">{fmt(k.valor, k.formato)}</div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
              {!k.semComparacao && <Variacao atual={k.valor} anterior={k.anterior} melhor={k.melhor} compacta />}
              {k.rodape && <span className="num text-tinta-3">{k.rodape}</span>}
            </div>
          </div>
        ))}
      </div>
    </Cartao>
  );
}

/** Número principal da home executiva (fundo Índigo). */
export function KpiDestaque({ item, grande = false }: { item: ItemKpi; grande?: boolean }) {
  return (
    <div className="min-w-0" {...attrKpi({ rotulo: item.rotulo, valor: item.valor, anterior: item.anterior, formato: item.formato })}>
      <div className="flex items-center gap-1.5 text-sm text-baby/85" title={item.ajuda}>
        {item.rotulo}
        <span aria-hidden className="cursor-help text-[11px] text-baby/60">ⓘ</span>
      </div>
      <div className={"num mt-2 leading-none font-semibold tracking-tight text-livestream " + (grande ? "text-[clamp(28px,2.4vw,40px)]" : "text-[clamp(24px,2vw,32px)]")}>
        {fmt(item.valor, item.formato)}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <VariacaoDestaque atual={item.valor} anterior={item.anterior} />
        {item.rodape && <span className="num text-baby/70">{item.rodape}</span>}
      </div>
    </div>
  );
}
