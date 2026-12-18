import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { lives, porHorario, resumo, serie } from "@/lib/dados/macro";
import { escopoPagina } from "@/lib/dados/escopo";
import { div, fmt } from "@/lib/formato";
import { kpi, opcoesEvolucao, pontosEvolucao, type ItemKpi } from "@/lib/kpi";
import { lerPeriodo } from "@/lib/periodo";
import { Cartao, PainelKpis } from "@/components/ui";
import { CabecalhoAnalise } from "@/components/cabecalho-analise";
import { GraficoEvolucao } from "@/components/graficos/evolucao";
import { MapaHorario } from "@/components/graficos/mapa-horario";

export const metadata: Metadata = { title: "Eficiência operacional" };
type SP = Promise<Record<string, string | string[] | undefined>>;

const FAIXAS = [
  { rotulo: "Até 30 min", ate: 30 * 60 },
  { rotulo: "30 min – 1 h", ate: 60 * 60 },
  { rotulo: "1 – 2 h", ate: 2 * 3600 },
  { rotulo: "2 – 3 h", ate: 3 * 3600 },
  { rotulo: "Mais de 3 h", ate: Infinity },
];

export default async function PaginaOperacao({ searchParams }: { searchParams: SP }) {
  const usuario = await exigirPermissao("macro:ver");
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const { escopo, filtro } = await escopoPagina(usuario, sp);
  const [{ atual, anterior }, evol, horarios, listaLives] = await Promise.all([
    resumo(periodo, escopo), serie(periodo, escopo), porHorario(periodo, escopo), lives(periodo, escopo),
  ]);
  const k = (id: string, extra?: Partial<ItemKpi>) => kpi(id, atual, anterior, extra);
  const ids = ["lives", "horas", "gmv_hora", "pct_com_venda", "duracao_live"];

  // Desempenho por duração da live (a partir da lista de lives do período)
  const faixas = FAIXAS.map((f) => ({ ...f, lives: 0, comVenda: 0, gmv: 0, seg: 0 }));
  for (const l of listaLives) {
    const f = faixas.find((x) => l.duracao_s < x.ate)!;
    f.lives++; f.gmv += l.gmv; f.seg += l.duracao_s; if (l.gmv > 0) f.comVenda++;
  }
  const maxGmvHora = Math.max(1, ...faixas.map((f) => div(f.gmv, f.seg / 3600) ?? 0));

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <CabecalhoAnalise titulo="Eficiência operacional" subtitulo={<>Volume, produtividade e planejamento da agenda de lives · <span className="num">{periodo.rotulo}</span></>} periodo={periodo} filtro={filtro} semValores={!escopo.valores} />

      <PainelKpis
        itens={[
          k("lives", { rodape: <>{fmt(atual.creators, "int")} contas com live</> }),
          k("horas"),
          k("duracao_live"),
          k("gmv_hora"),
          k("gmv_live"),
          k("pct_com_venda"),
          {
            id: "sem_venda", rotulo: "Lives sem venda", formato: "int", melhor: "menor",
            valor: atual.lives - atual.lives_com_venda, anterior: anterior.lives - anterior.lives_com_venda,
            ajuda: "Lives com GMV atribuído zero no período.",
            rodape: <>{fmt(div(atual.lives - atual.lives_com_venda, atual.lives), "pct")} do total</>,
          },
          k("creators"),
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Cartao titulo="Melhores horários" subtitulo="Dia da semana × hora de início da live">
          <MapaHorario celulas={horarios} />
        </Cartao>
        <Cartao titulo="Desempenho por duração da live" subtitulo="Lives do período agrupadas pela duração">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] tracking-wider text-tinta-3 uppercase">
                <tr>
                  <th className="pb-2 font-medium">Duração</th>
                  <th className="pb-2 text-right font-medium">Lives</th>
                  <th className="pb-2 text-right font-medium">Com venda</th>
                  <th className="pb-2 text-right font-medium">GMV</th>
                  <th className="w-[38%] pb-2 pl-4 font-medium">GMV por hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-grade">
                {faixas.map((f) => {
                  const gh = div(f.gmv, f.seg / 3600);
                  return (
                    <tr key={f.rotulo}>
                      <td className="py-2.5 font-medium text-tinta">{f.rotulo}</td>
                      <td className="num py-2.5 text-right">{fmt(f.lives, "int")}</td>
                      <td className="num py-2.5 text-right">{f.lives ? fmt(div(f.comVenda, f.lives), "pct") : "–"}</td>
                      <td className="num py-2.5 text-right">{fmt(f.gmv, "brl")}</td>
                      <td className="py-2.5 pl-4">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-grade" aria-hidden>
                            <div className="h-full rounded-full bg-online" style={{ width: `${((gh ?? 0) / maxGmvHora) * 100}%` }} />
                          </div>
                          <span className="num w-20 text-right">{f.lives ? fmt(gh, "brl") : "–"}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-tinta-3">Ajuda a decidir a duração ideal: compare a taxa de lives com venda e o GMV por hora entre as faixas.</p>
        </Cartao>
      </div>

      <Cartao titulo="Evolução" subtitulo={evol.grao === "dia" ? "Por dia" : "Por semana (segunda a domingo)"}>
        <GraficoEvolucao
          pontos={pontosEvolucao(evol.pontos, ids)}
          grao={evol.grao}
          opcoes={opcoesEvolucao(ids, { lives: "Lives", horas: "Horas", gmv_hora: "GMV/hora", pct_com_venda: "% com venda", duracao_live: "Duração média" })}
        />
      </Cartao>
    </div>
  );
}
