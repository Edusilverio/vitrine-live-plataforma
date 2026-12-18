"use client";

import { useState } from "react";
import { xlsxDaPagina } from "@/lib/exportar";
import { IconeBaixar } from "./icones";
import { usePermissoesTela } from "./permissoes-tela";

/** Exporta a página atual: Excel (.xlsx), Google Sheets (cria no Drive de quem exporta) e PDF (impressão do navegador). */
export function BotoesExportar() {
  const { exportar } = usePermissoesTela();
  const [ocupado, setOcupado] = useState<"" | "sheets">("");
  const [erro, setErro] = useState("");

  function baixarXlsx() {
    setErro("");
    try {
      const { arquivo, bytes } = xlsxDaPagina();
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: arquivo });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5_000);
    } catch (e) {
      console.error(e);
      setErro("Não foi possível gerar a planilha.");
    }
  }

  async function abrirSheets() {
    setErro("");
    // A aba abre já no clique (senão o navegador bloqueia o pop-up); o endereço vem depois.
    const aba = window.open("", "_blank");
    if (aba) aba.document.write("<p style='font-family:sans-serif;padding:24px'>Preparando a planilha no Google Sheets…</p>");
    setOcupado("sheets");
    try {
      const { arquivo, bytes } = xlsxDaPagina();
      const r = await fetch("/exportar/sheets", {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream", "X-Nome": encodeURIComponent(arquivo.replace(/\.xlsx$/, "")) },
        body: bytes as BodyInit,
      });
      const j = (await r.json().catch(() => ({}))) as { url?: string; erro?: string };
      if (!r.ok || !j.url) throw new Error(j.erro ?? "Falha ao enviar.");
      if (aba) aba.location.href = j.url; else window.location.href = j.url;
    } catch (e) {
      aba?.close();
      setErro(e instanceof Error ? e.message : "Falha ao abrir no Google Sheets.");
    } finally {
      setOcupado("");
    }
  }

  function pdf() {
    // PDF sempre no tema claro; volta ao tema escolhido depois da impressão.
    const html = document.documentElement;
    const escuro = html.classList.contains("dark");
    if (escuro) {
      html.classList.remove("dark");
      window.addEventListener("afterprint", () => html.classList.add("dark"), { once: true });
    }
    setTimeout(() => window.print(), escuro ? 150 : 0); // dá tempo dos gráficos repintarem
  }

  const botao = "inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-tinta-2 transition hover:bg-fundo hover:text-online disabled:opacity-60";
  if (!exportar) return null;
  return (
    <div className="nao-imprimir flex flex-col items-end gap-1">
      <div role="group" aria-label="Exportar relatório" className="flex divide-x divide-borda overflow-hidden rounded-xl border border-borda bg-superficie">
        <span className="hidden items-center px-2.5 text-tinta-3 sm:flex" title="Exportar relatório"><IconeBaixar className="size-4" /></span>
        <button type="button" onClick={baixarXlsx} className={botao} title="Baixar planilha Excel (.xlsx) com os números e as tabelas completas desta página">Excel</button>
        {!process.env.DEMO && <button type="button" onClick={abrirSheets} disabled={!!ocupado} className={botao} title="Criar uma planilha no seu Google Drive e abrir no Google Sheets">
          {ocupado === "sheets" ? "Abrindo…" : "Google Sheets"}
        </button>}
        <button type="button" onClick={pdf} className={botao} title="Gerar PDF (na janela de impressão, escolha “Salvar como PDF”)">PDF</button>
      </div>
      {erro && <p role="alert" className="max-w-72 text-right text-xs text-critico">{erro}</p>}
    </div>
  );
}
