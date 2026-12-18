"use client";

import { useMemo, useState } from "react";
import { useExportar } from "../dados-exportaveis";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { brlCompacto, compacto, fmt, type Formato } from "@/lib/formato";
import { TabelaDados } from "../tabela-dados";

export type PontoEvolucao = { data: string } & Record<string, number | string | null>;
type Opcao = { chave: string; rotulo: string; formato: Formato };

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const rotuloData = (d: string, grao: string) => {
  const [, m, dia] = d.split("-");
  return grao === "semana" ? `${dia}/${m}` : `${dia}/${m}`;
};
const rotuloLongo = (d: string, grao: string) => {
  const x = new Date(d + "T12:00:00Z");
  const [a, m, dia] = d.split("-");
  return grao === "semana" ? `Semana de ${dia}/${m}/${a}` : `${SEMANA[x.getUTCDay()]}, ${dia}/${m}/${a}`;
};

export function GraficoEvolucao({ pontos, grao, opcoes }: { pontos: PontoEvolucao[]; grao: "dia" | "semana"; opcoes: Opcao[] }) {
  const [sel, setSel] = useState(opcoes[0].chave);
  const [modo, setModo] = useState<"grafico" | "tabela">("grafico");
  const op = opcoes.find((o) => o.chave === sel)!;
  const eixo = (v: number) => (op.formato.startsWith("brl") ? brlCompacto(v) : op.formato.startsWith("pct") ? fmt(v, "pct") : compacto(v));
  const dados = pontos.map((p) => ({ ...p, valor: p[sel] == null ? null : Number(p[sel]) }));
  const attrExportar = useExportar(useMemo(() => ({
    titulo: grao === "dia" ? "Evolução diária" : "Evolução semanal",
    colunas: [{ chave: "data", rotulo: grao === "dia" ? "Data" : "Semana (segunda)", formato: "data" as const }, ...opcoes.map((o) => ({ chave: o.chave, rotulo: o.rotulo, formato: o.formato }))],
    linhas: pontos,
  }), [pontos, opcoes, grao]));

  return (
    <div {...attrExportar}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Métrica" className="flex flex-wrap gap-1">
          {opcoes.map((o) => (
            <button
              key={o.chave} role="tab" aria-selected={sel === o.chave} type="button" onClick={() => setSel(o.chave)}
              className={"rounded-full px-3 py-1 text-sm transition " + (sel === o.chave ? "bg-realce font-medium text-online ring-1 ring-online/20" : "text-tinta-2 hover:bg-fundo")}
            >
              {o.rotulo}
            </button>
          ))}
        </div>
        <div className="flex rounded-lg border border-borda p-0.5 text-xs">
          {(["grafico", "tabela"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setModo(m)} aria-pressed={modo === m}
              className={"rounded-md px-2.5 py-1 " + (modo === m ? "bg-fundo font-medium text-online" : "text-tinta-2")}>
              {m === "grafico" ? "Gráfico" : "Tabela"}
            </button>
          ))}
        </div>
      </div>

      {modo === "grafico" ? (
        <div className="h-72" role="img" aria-label={`${op.rotulo} por ${grao}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dados} margin={{ top: 8, right: 4, bottom: 0, left: 4 }} barCategoryGap="18%">
              <CartesianGrid vertical={false} stroke="var(--color-grade)" />
              <XAxis dataKey="data" tickFormatter={(d) => rotuloData(d, grao)} interval="preserveStartEnd" minTickGap={18} tickLine={false}
                axisLine={{ stroke: "var(--color-eixo)" }} tick={{ fill: "var(--color-tinta-2)", fontSize: 12 }} />
              <YAxis tickFormatter={eixo} tickLine={false} axisLine={false} width={84} tick={{ fill: "var(--color-tinta-2)", fontSize: 12 }} />
              <Tooltip
                cursor={{ fill: "var(--color-online)", fillOpacity: 0.08 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as PontoEvolucao & { valor: number | null };
                  return (
                    <div className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm shadow-lg">
                      <div className="text-xs text-tinta-2">{rotuloLongo(p.data, grao)}</div>
                      <div className="num mt-0.5 font-semibold text-tinta">{op.rotulo}: {fmt(p.valor, op.formato)}</div>
                      {sel !== "lives" && <div className="num text-xs text-tinta-2">{fmt(Number(p.lives), "int")} lives</div>}
                    </div>
                  );
                }}
              />
              <Bar dataKey="valor" fill="var(--color-online)" radius={[4, 4, 0, 0]} maxBarSize={24} activeBar={{ fill: "var(--color-online-600)" }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto">
          <TabelaDados semExportar
            linhas={pontos.map((p) => ({ ...p }))}
            ordemInicial={{ chave: "data", desc: true }}
            limiteInicial={400}
            colunas={[{ chave: "data", rotulo: grao === "dia" ? "Dia" : "Semana", formato: "data" }, ...opcoes.map((o) => ({ chave: o.chave, rotulo: o.rotulo, formato: o.formato }))]}
          />
        </div>
      )}
    </div>
  );
}
