"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { fmt, type Formato } from "@/lib/formato";
import { useExportar } from "./dados-exportaveis";

export type Coluna = {
  chave: string;
  rotulo: string;
  formato?: Formato | "texto" | "data" | "variacao";
  /** Mostra uma barra proporcional ao maior valor da coluna. */
  barra?: boolean;
  ajuda?: string;
  /** Coluna sempre visível à esquerda. */
  fixa?: boolean;
};

type Linha = Record<string, unknown>;

function dataBR(s: unknown) {
  if (typeof s !== "string" || s.length < 10) return "–";
  const [a, m, d] = s.slice(0, 10).split("-");
  return `${d}/${m}/${a.slice(2)}`;
}

export function TabelaDados({
  colunas, linhas, ordemInicial, busca, linkPara, linkRotulo, vazio = "Nenhum registro no período.", limiteInicial = 50, subtituloLinha, semExportar = false,
}: {
  /** Não entra na exportação (ex.: tabela de um gráfico que já se registra). */
  semExportar?: boolean;
  colunas: Coluna[];
  linhas: Linha[];
  ordemInicial?: { chave: string; desc: boolean };
  /** Chaves usadas na busca por texto. */
  busca?: string[];
  /** Monta um link a partir de um campo: ex. { base: "/lives?creator=", campo: "creator" } */
  linkPara?: { base: string; campo: string; extra?: string };
  linkRotulo?: string;
  vazio?: string;
  limiteInicial?: number;
  subtituloLinha?: string;
}) {
  const [ordem, setOrdem] = useState(ordemInicial ?? { chave: colunas[0].chave, desc: false });
  const [texto, setTexto] = useState("");
  const [limite, setLimite] = useState(limiteInicial);
  // Exporta todas as linhas (não só as mostradas), com o subtítulo da linha como coluna extra.
  const exportar = useMemo(() => semExportar ? null : {
    colunas: subtituloLinha ? [colunas[0], { chave: subtituloLinha, rotulo: "Conta / ID", formato: "texto" as const }, ...colunas.slice(1)] : colunas,
    linhas,
  }, [semExportar, colunas, linhas, subtituloLinha]);
  const attrExportar = useExportar(exportar);

  const maximos = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of colunas) if (c.barra) m[c.chave] = Math.max(0, ...linhas.map((l) => Number(l[c.chave]) || 0));
    return m;
  }, [colunas, linhas]);

  const filtradas = useMemo(() => {
    const t = texto.trim().toLowerCase();
    let r = t && busca ? linhas.filter((l) => busca.some((k) => String(l[k] ?? "").toLowerCase().includes(t))) : linhas;
    r = [...r].sort((a, b) => {
      const x = a[ordem.chave], y = b[ordem.chave];
      const nx = x == null || (typeof x === "number" && !isFinite(x)), ny = y == null || (typeof y === "number" && !isFinite(y));
      if (nx && ny) return 0;
      if (nx) return 1; // vazios sempre no fim
      if (ny) return -1;
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR");
      return ordem.desc ? -c : c;
    });
    return r;
  }, [linhas, texto, busca, ordem]);

  function celula(c: Coluna, l: Linha) {
    const v = l[c.chave];
    if (c.formato === "texto" || c.formato === undefined) return <span>{String(v ?? "–")}</span>;
    if (c.formato === "data") return <span className="num">{dataBR(v)}</span>;
    if (c.formato === "variacao") {
      if (v == null || !isFinite(Number(v))) return <span className="text-tinta-3">–</span>;
      const n = Number(v);
      return (
        <span className={"num inline-flex items-center gap-1 " + (n > 0.0005 ? "text-bom" : n < -0.0005 ? "text-critico" : "text-tinta-2")}>
          <span aria-hidden className="text-[9px]">{n > 0.0005 ? "▲" : n < -0.0005 ? "▼" : "■"}</span>
          {(n > 0 ? "+" : "") + fmt(n, "pct")}
        </span>
      );
    }
    const n = v == null ? null : Number(v);
    const txt = fmt(n, c.formato);
    if (!c.barra) return <span className="num">{txt}</span>;
    const pct = maximos[c.chave] ? Math.max(0, (n ?? 0) / maximos[c.chave]) * 100 : 0;
    return (
      <div className="flex items-center justify-end gap-2">
        <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-grade lg:block" aria-hidden>
          <div className="h-full rounded-full bg-online" style={{ width: `${pct}%` }} />
        </div>
        <span className="num min-w-[5.5rem] text-right">{txt}</span>
      </div>
    );
  }

  return (
    <div {...attrExportar}>
      {busca && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <input
            type="search" value={texto} onChange={(e) => { setTexto(e.target.value); setLimite(limiteInicial); }}
            placeholder="Buscar..." aria-label="Buscar na tabela"
            className="w-full max-w-xs rounded-lg border border-borda bg-superficie px-3 py-2 text-sm outline-none focus:border-online"
          />
          <span className="text-sm text-tinta-3">{filtradas.length} {filtradas.length === 1 ? "registro" : "registros"}</span>
        </div>
      )}
      <div className="rolagem -mx-1">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              {colunas.map((c, i) => {
                const ativa = ordem.chave === c.chave;
                const numerica = c.formato && !["texto", "data"].includes(c.formato);
                return (
                  <th
                    key={c.chave} scope="col"
                    aria-sort={ativa ? (ordem.desc ? "descending" : "ascending") : "none"}
                    className={
                      "sticky top-0 border-b border-borda bg-superficie px-3 py-2.5 text-xs font-medium whitespace-nowrap text-tinta-2 " +
                      (numerica ? "text-right " : "text-left ") + (c.fixa && i === 0 ? "left-0 z-10" : "")
                    }
                  >
                    <button
                      type="button" title={c.ajuda}
                      onClick={() => setOrdem((o) => ({ chave: c.chave, desc: o.chave === c.chave ? !o.desc : !!numerica }))}
                      className={"inline-flex items-center gap-1 hover:text-online " + (ativa ? "text-online" : "")}
                    >
                      {c.rotulo}
                      <span aria-hidden className="text-[9px]">{ativa ? (ordem.desc ? "▼" : "▲") : ""}</span>
                    </button>
                  </th>
                );
              })}
              {linkPara && <th className="border-b border-borda bg-superficie" />}
            </tr>
          </thead>
          <tbody>
            {filtradas.slice(0, limite).map((l, idx) => (
              <tr key={idx} className="group">
                {colunas.map((c, i) => {
                  const numerica = c.formato && !["texto", "data"].includes(c.formato);
                  return (
                    <td
                      key={c.chave}
                      className={
                        "border-b border-grade px-3 py-2.5 whitespace-nowrap group-hover:bg-fundo " +
                        (numerica ? "text-right " : "text-left ") +
                        (c.fixa && i === 0 ? "sticky left-0 bg-superficie font-medium text-tinta " : "text-tinta ")
                      }
                    >
                      {i === 0 && subtituloLinha ? (
                        <div className="max-w-[18rem]">
                          <div className="truncate" title={String(l[c.chave] ?? "")}>{celula(c, l)}</div>
                          <div className="truncate text-xs font-normal text-tinta-3">{String(l[subtituloLinha] ?? "")}</div>
                        </div>
                      ) : (
                        celula(c, l)
                      )}
                    </td>
                  );
                })}
                {linkPara && (
                  <td className="border-b border-grade px-3 py-2.5 text-right whitespace-nowrap group-hover:bg-fundo">
                    <Link
                      href={`${linkPara.base}${encodeURIComponent(String(l[linkPara.campo]))}${linkPara.extra ?? ""}`}
                      className="text-xs font-medium text-online-600 hover:underline"
                    >
                      {linkRotulo ?? "Ver"} →
                    </Link>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!filtradas.length && <p className="py-8 text-center text-sm text-tinta-3">{vazio}</p>}
      {filtradas.length > limite && (
        <div className="mt-4 text-center">
          <button type="button" onClick={() => setLimite((x) => x + 100)} className="rounded-lg border border-borda px-4 py-2 text-sm font-medium text-online hover:bg-fundo">
            Mostrar mais ({filtradas.length - limite} restantes)
          </button>
        </div>
      )}
    </div>
  );
}
