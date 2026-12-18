"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { brlCompacto, fmt } from "@/lib/formato";

export type OrigemLoja = { loja: string; gmv_live: number; gmv_video: number; gmv_cartao: number; outros: number; gmv: number };

// Ordem validada (daltonismo e contraste) + cinza neutro para "Outros".
const SERIES = [
  { chave: "gmv_live", rotulo: "LIVE", cor: "var(--color-serie-1)" },
  { chave: "gmv_video", rotulo: "Vídeo", cor: "var(--color-serie-2)" },
  { chave: "gmv_cartao", rotulo: "Vitrine (cartão)", cor: "var(--color-serie-3)" },
  { chave: "outros", rotulo: "Outras origens", cor: "var(--color-serie-outros)" },
] as const;

export function GraficoOrigemLojas({ dados }: { dados: OrigemLoja[] }) {
  const altura = Math.max(220, dados.length * 34 + 60);
  return (
    <div>
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-tinta-2" aria-label="Legenda">
      {SERIES.map((s) => (
        <li key={s.chave} className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm" style={{ background: s.cor }} /> {s.rotulo}
        </li>
      ))}
    </ul>
    <div style={{ height: altura }} role="img" aria-label="GMV por origem nas maiores lojas">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap="28%">
          <CartesianGrid horizontal={false} stroke="var(--color-grade)" />
          <XAxis type="number" tickFormatter={brlCompacto} tickLine={false} axisLine={false} tick={{ fill: "var(--color-tinta-2)", fontSize: 12 }} />
          <YAxis type="category" dataKey="loja" width={170} tickLine={false} axisLine={false} tick={{ fill: "var(--color-tinta)", fontSize: 12 }} />
          <Tooltip
            cursor={{ fill: "var(--color-online)", fillOpacity: 0.08 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as OrigemLoja;
              return (
                <div className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm shadow-lg">
                  <div className="font-semibold text-tinta">{p.loja}</div>
                  <div className="num mb-1 text-xs text-tinta-2">GMV total {fmt(p.gmv, "brl")}</div>
                  {SERIES.map((s) => (
                    <div key={s.chave} className="num flex items-center gap-2 text-xs text-tinta">
                      <span className="inline-block size-2.5 rounded-sm" style={{ background: s.cor }} />
                      <span className="w-28">{s.rotulo}</span>
                      <span className="ml-auto">{fmt(p[s.chave], "brl")}</span>
                      <span className="w-12 text-right text-tinta-2">{fmt(p.gmv ? p[s.chave] / p.gmv : null, "pct")}</span>
                    </div>
                  ))}
                </div>
              );
            }}
          />
          {SERIES.map((s, i) => (
            <Bar key={s.chave} dataKey={s.chave} name={s.rotulo} stackId="o" fill={s.cor} maxBarSize={22}
              stroke="var(--color-superficie)" strokeWidth={1}
              radius={i === SERIES.length - 1 ? [0, 4, 4, 0] : 0} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
    </div>
  );
}
