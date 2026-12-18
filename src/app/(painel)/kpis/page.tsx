import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { METRICAS, STATUS_ROTULO, type Grupo, type Status } from "@/lib/metricas";
import { CabecalhoPagina } from "@/components/ui";

export const metadata: Metadata = { title: "Catálogo de KPIs" };

const ESTILO: Record<Status, string> = {
  ativo: "bg-realce text-online",
  disponivel: "bg-amarelo-store text-[#6b4a00] dark:bg-[#3a2c0a] dark:text-amarelo-friend",
  novo_dado: "bg-purple-baby text-[#3b3d73] dark:bg-[#26284a] dark:text-purple-baby",
};
const MARCA: Record<Status, string> = { ativo: "●", disponivel: "◐", novo_dado: "○" };

export default async function PaginaKpis() {
  await exigirPermissao("kpis:ver");
  const grupos = [...new Set(METRICAS.map((m) => m.grupo))] as Grupo[];
  const contagem = (s: Status) => METRICAS.filter((m) => m.status === s).length;

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <CabecalhoPagina
        titulo="Catálogo de KPIs"
        subtitulo="Como cada número da plataforma é calculado, e o que ainda falta para medir o resto do live commerce."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {(["ativo", "disponivel", "novo_dado"] as Status[]).map((s) => (
          <div key={s} className="flex items-center gap-3 rounded-xl border border-borda bg-superficie px-4 py-3">
            <span className={"rounded-md px-2 py-0.5 text-xs font-medium " + ESTILO[s]}>{MARCA[s]} {STATUS_ROTULO[s]}</span>
            <span className="num ml-auto text-xl font-semibold text-tinta">{contagem(s)}</span>
          </div>
        ))}
      </div>

      <p className="text-sm text-tinta-2">
        Regras gerais: taxas são sempre <b>ponderadas</b> (soma do numerador ÷ soma do denominador no período), nunca média de taxas por live.
        Datas no horário de Brasília. Espectadores somam por live: a mesma pessoa em duas lives conta duas vezes.
        As métricas <b>em construção</b> dependem de dados que ainda não estão no banco (receita, custos, metas, agenda...) e entram no painel conforme forem integrados.
      </p>

      {grupos.map((g) => (
        <section key={g} className="rounded-2xl border border-borda bg-superficie">
          <h2 className="border-b border-borda px-5 py-3 text-lg font-semibold text-online">{g}</h2>
          <ul className="divide-y divide-grade">
            {METRICAS.filter((m) => m.grupo === g).map((m) => (
              <li key={m.id} className="grid gap-2 px-5 py-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_13rem] md:gap-6">
                <div>
                  <div className="font-medium text-tinta">{m.nome}</div>
                  <p className="mt-0.5 text-sm text-tinta-2">{m.definicao}</p>
                  {m.nota && <p className="mt-1 text-xs text-tinta-3">{m.nota}</p>}
                </div>
                <div className="text-sm">
                  <div className="font-mono text-[13px] text-tinta">{m.formula}</div>
                  <div className="mt-1 text-xs text-tinta-3">Fonte: {m.fonte}</div>
                </div>
                <div>
                  <span className={"inline-block rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap " + ESTILO[m.status]}>
                    {MARCA[m.status]} {STATUS_ROTULO[m.status]}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
