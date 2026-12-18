// Peças das telas do Painel da LIVE (tráfego, seguidores, GMV Max, público). Componentes de servidor, sem estado.
import { div, fmt } from "@/lib/formato";
import type { LinhaCanal, LinhaGmvMax, LinhaPublico, LinhaSeguidores } from "@/lib/dados/live";
import { Aviso } from "./ui";

/** Avisa quando parte das lives do período ainda não tem o Painel da LIVE coletado. */
export function AvisoCobertura({ comPainel, total }: { comPainel: number; total: number }) {
  if (total === 0 || comPainel >= total * 0.95) return null;
  return (
    <Aviso tom="alerta">
      <span className="num">{fmt(comPainel, "int")} de {fmt(total, "int")}</span> lives do período ({fmt(div(comPainel, total), "pct")}) já têm o
      Painel da LIVE coletado. Os números desta página valem só para elas; a cobertura cresce conforme a extração avança.
    </Aviso>
  );
}

/** Barra horizontal fina de participação (0–1). */
function Barra({ parte, cor = "bg-serie-1" }: { parte: number | null; cor?: string }) {
  const w = Math.max(0, Math.min(1, parte ?? 0)) * 100;
  return (
    <div className="h-2 w-full rounded-full bg-grade" aria-hidden>
      <div className={"h-2 rounded-full " + cor} style={{ width: `${w}%` }} />
    </div>
  );
}

const cab = "text-[11px] font-medium tracking-wider text-tinta-3 uppercase";

/** Origem do tráfego: canais principais com subcanais recolhíveis. */
export function TabelaCanais({ linhas }: { linhas: LinhaCanal[] }) {
  const principais = linhas.filter((l) => !l.canal_pai).sort((a, b) => b.gmv - a.gmv);
  const gmvTotal = principais.reduce((s, l) => s + l.gmv, 0);
  const visTotal = principais.reduce((s, l) => s + l.visualizacoes, 0);
  if (!principais.length) return <p className="py-10 text-center text-sm text-tinta-3">Sem dados de tráfego no período.</p>;

  const grade = "grid grid-cols-[minmax(9rem,1.4fr)_minmax(6rem,2fr)_repeat(4,minmax(5.5rem,1fr))] items-center gap-x-4";
  const celulas = (l: LinhaCanal, gmvBase: number, visBase: number) => (
    <>
      <span className="num text-right">{fmt(l.gmv, "brl")}</span>
      <span className="num text-right">{fmt(div(l.gmv, gmvBase), "pct")}</span>
      <span className="num text-right">{fmt(div(l.visualizacoes, visBase), "pct")}</span>
      <span className="num text-right">{fmt(div(l.gmv * 1000, l.visualizacoes), "brl2")}</span>
    </>
  );

  return (
    <div className="rolagem">
      <div className="min-w-[46rem] text-sm">
        <div className={grade + " border-b border-grade pb-2 " + cab}>
          <span>Canal</span><span>Parte do GMV</span>
          <span className="text-right">GMV</span><span className="text-right">% GMV</span>
          <span className="text-right" title="Parte das visualizações">% visualiz.</span>
          <span className="text-right" title="GMV por mil visualizações">GPM</span>
        </div>
        {principais.map((p) => {
          const subs = linhas.filter((l) => l.canal_pai === p.canal).sort((a, b) => b.gmv - a.gmv);
          const linha = (
            <>
              <span className="flex items-center gap-1.5 font-medium text-tinta">
                {subs.length > 0 && <span aria-hidden className="text-[10px] text-tinta-3 transition group-open:rotate-90">▶</span>}
                {p.canal}
              </span>
              <Barra parte={div(p.gmv, gmvTotal)} />
              {celulas(p, gmvTotal, visTotal)}
            </>
          );
          return subs.length ? (
            <details key={p.canal} className="group border-b border-grade">
              <summary className={grade + " cursor-pointer list-none py-2.5 hover:bg-fundo [&::-webkit-details-marker]:hidden"}>{linha}</summary>
              <div className="pb-2">
                {subs.map((s) => (
                  <div key={s.canal} className={grade + " py-1.5 text-tinta-2"}>
                    <span className="pl-5">{s.canal}</span>
                    <Barra parte={div(s.gmv, gmvTotal)} cor="bg-serie-1/50" />
                    {celulas(s, gmvTotal, visTotal)}
                  </div>
                ))}
              </div>
            </details>
          ) : (
            <div key={p.canal} className={grade + " border-b border-grade py-2.5"}>{linha}</div>
          );
        })}
      </div>
    </div>
  );
}

const ORDEM_GRUPOS = ["Não seguidores", "Novos seguidores", "Já seguiam"];
const COR_GRUPO = ["bg-serie-1", "bg-serie-2", "bg-serie-3"];

/** GMV por relação com o perfil: barra segmentada + tabela. */
export function BlocoSeguidores({ linhas }: { linhas: LinhaSeguidores[] }) {
  const ord = [...linhas].sort((a, b) => ORDEM_GRUPOS.indexOf(a.grupo) - ORDEM_GRUPOS.indexOf(b.grupo));
  const total = ord.reduce((s, l) => s + l.gmv, 0);
  if (!total) return <p className="py-10 text-center text-sm text-tinta-3">Sem vendas no período.</p>;
  const cor = (g: string) => COR_GRUPO[ORDEM_GRUPOS.indexOf(g)] ?? "bg-serie-outros";

  return (
    <div className="space-y-5">
      <div>
        <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Parte do GMV por grupo">
          {ord.map((l) => <div key={l.grupo} className={cor(l.grupo)} style={{ width: `${(l.gmv / total) * 100}%` }} title={`${l.grupo}: ${fmt(l.gmv / total, "pct")}`} />)}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-tinta-2">
          {ord.map((l) => (
            <span key={l.grupo} className="inline-flex items-center gap-1.5">
              <span className={"size-2.5 rounded-sm " + cor(l.grupo)} aria-hidden />
              {l.grupo} <span className="num font-medium text-tinta">{fmt(l.gmv / total, "pct")}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="rolagem">
        <table className="w-full min-w-[32rem] text-sm">
          <thead className={"text-left " + cab}>
            <tr>
              <th className="pb-2 font-medium">Grupo</th>
              <th className="pb-2 text-right font-medium">Espectadores</th>
              <th className="pb-2 text-right font-medium">Compradores</th>
              <th className="pb-2 text-right font-medium" title="Compradores ÷ espectadores">Conversão</th>
              <th className="pb-2 text-right font-medium">GMV</th>
              <th className="pb-2 text-right font-medium" title="GMV ÷ pedidos">Ticket</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-grade">
            {ord.map((l) => (
              <tr key={l.grupo}>
                <td className="py-2 font-medium">{l.grupo}</td>
                <td className="num py-2 text-right">{fmt(l.espectadores, "compacto")}</td>
                <td className="num py-2 text-right">{fmt(l.compradores, "int")}</td>
                <td className="num py-2 text-right">{fmt(div(l.compradores, l.espectadores), "pct2")}</td>
                <td className="num py-2 text-right">{fmt(l.gmv, "brl")}</td>
                <td className="num py-2 text-right">{fmt(div(l.gmv, l.pedidos), "brl2")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Lado a lado: lives com e sem GMV Max. */
export function ComparacaoGmvMax({ linhas }: { linhas: LinhaGmvMax[] }) {
  const com = linhas.find((l) => l.gmv_max);
  const sem = linhas.find((l) => !l.gmv_max);
  const total = (com?.gmv ?? 0) + (sem?.gmv ?? 0);
  if (!com && !sem) return <p className="py-10 text-center text-sm text-tinta-3">Sem lives no período.</p>;
  const metricas: { rotulo: string; v: (l?: LinhaGmvMax) => string; ajuda?: string }[] = [
    { rotulo: "Lives", v: (l) => fmt(l?.lives ?? 0, "int") },
    { rotulo: "GMV", v: (l) => fmt(l?.gmv ?? 0, "brl") },
    { rotulo: "% do GMV", v: (l) => fmt(div(l?.gmv ?? 0, total), "pct") },
    { rotulo: "GMV por live", v: (l) => fmt(div(l?.gmv, l?.lives), "brl") },
    { rotulo: "GMV por hora", v: (l) => fmt(div(l?.gmv, l?.horas), "brl") },
    { rotulo: "Espectadores por live", v: (l) => fmt(div(l?.espectadores, l?.lives), "int") },
    { rotulo: "GPM", v: (l) => fmt(div((l?.gmv ?? 0) * 1000, l?.visualizacoes), "brl2"), ajuda: "GMV por mil visualizações" },
  ];
  return (
    <table className="w-full text-sm">
      <thead className={"text-left " + cab}>
        <tr><th className="pb-2 font-medium" /><th className="pb-2 text-right font-medium">Com GMV Max</th><th className="pb-2 text-right font-medium">Sem GMV Max</th></tr>
      </thead>
      <tbody className="divide-y divide-grade">
        {metricas.map((m) => (
          <tr key={m.rotulo}>
            <td className="py-2 text-tinta-2" title={m.ajuda}>{m.rotulo}</td>
            <td className="num py-2 text-right font-medium">{m.v(com)}</td>
            <td className="num py-2 text-right">{m.v(sem)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const DIMENSOES: { id: string; titulo: string; limite?: number }[] = [
  { id: "Gênero", titulo: "Gênero" },
  { id: "Idade", titulo: "Idade" },
  { id: "Tipo de cliente", titulo: "Tipo de cliente" },
  { id: "Região", titulo: "Região (principais)", limite: 6 },
];
const PERFIS = [
  { id: "Espectadores", cor: "bg-serie-2" },
  { id: "Compradores", cor: "bg-serie-1" },
];

/** Perfil do público: espectadores × compradores em cada dimensão. */
export function PerfilPublico({ linhas }: { linhas: LinhaPublico[] }) {
  if (!linhas.length) return <p className="py-10 text-center text-sm text-tinta-3">Sem dados de público no período.</p>;
  const parte = (perfil: string, dim: string, cat: string) => linhas.find((l) => l.perfil === perfil && l.dimensao === dim && l.categoria === cat)?.parte ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-tinta-2">
        {PERFIS.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1.5"><span className={"size-2.5 rounded-sm " + p.cor} aria-hidden />{p.id}</span>
        ))}
      </div>
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        {DIMENSOES.map((d) => {
          // Categorias na ordem dos compradores (quem compra é o que importa); depois as que só aparecem em espectadores.
          const cats: string[] = [];
          for (const perfil of ["Compradores", "Espectadores"])
            for (const l of linhas) if (l.perfil === perfil && l.dimensao === d.id && !cats.includes(l.categoria)) cats.push(l.categoria);
          const lista = d.limite ? cats.slice(0, d.limite) : cats;
          const perfis = PERFIS.filter((p) => linhas.some((l) => l.perfil === p.id && l.dimensao === d.id));
          if (!lista.length) return null;
          return (
            <div key={d.id}>
              <h3 className={cab + " mb-2"}>{d.titulo}</h3>
              <div className="space-y-2.5">
                {lista.map((c) => (
                  <div key={c} className="grid grid-cols-[minmax(7rem,10rem)_1fr] items-center gap-3 text-sm">
                    <span className="truncate text-tinta-2" title={c}>{c}</span>
                    <div className="space-y-1">
                      {perfis.map((p) => {
                        const v = parte(p.id, d.id, c);
                        return (
                          <div key={p.id} className="grid grid-cols-[1fr_3.5rem] items-center gap-2" title={`${p.id}: ${fmt(v, "pct")}`}>
                            <Barra parte={v} cor={p.cor} />
                            <span className="num text-right text-xs text-tinta">{v === null ? "–" : fmt(v, "pct")}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              {d.id === "Região" && <p className="mt-2 text-xs text-tinta-3">O painel mostra só as principais regiões de cada live; estados menores ficam subestimados.</p>}
              {d.id === "Tipo de cliente" && <p className="mt-2 text-xs text-tinta-3">Só existe para compradores.</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
