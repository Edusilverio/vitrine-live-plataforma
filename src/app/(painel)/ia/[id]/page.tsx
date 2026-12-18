import { notFound, redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/auth/sessao";
import { podeUsarIA } from "@/lib/ia/acesso";
import { obterRelatorio } from "@/lib/ia/uso";
import { Markdown } from "@/components/ia/markdown";
import { BotaoImprimir } from "./imprimir";

// Título do documento = título do relatório (vira o nome sugerido do PDF).
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const u = await usuarioAtual();
  const r = u && podeUsarIA(u) ? await obterRelatorio(decodeURIComponent((await params).id), u.email) : null;
  return { title: { absolute: r?.r.titulo ? `${r.r.titulo} · Vitrine Live` : "Relatório · Vitrine Live" } };
}

// PDF: A4 em pé (o resto da plataforma imprime deitado), margens para o texto respirar.
const PAGINA = "@page { size: A4 portrait; margin: 15mm 14mm 16mm; }";

const botao = "rounded-lg border border-borda px-3 py-1.5 text-sm text-tinta-2 hover:bg-fundo";
const br = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");

/** Relatório em página inteira, para ler com calma ou salvar em PDF pela impressão do navegador. */
export default async function PaginaRelatorioIA({ params }: { params: Promise<{ id: string }> }) {
  const u = await usuarioAtual();
  if (!u) redirect("/login");
  if (!podeUsarIA(u)) redirect("/sem-acesso");
  const r = await obterRelatorio(decodeURIComponent((await params).id), u.email);
  if (!r) notFound();
  const [de, ate] = r.r.periodo.split("|");
  return (
    <div className="relatorio-ia mx-auto max-w-4xl">
      <style>{PAGINA}</style>
      <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
        <p className="text-xs text-tinta-3">Gerado com IA ({r.r.modelo}) a partir do BigQuery · {br(de)} a {br(ate)} · função em teste: pode conter erros, confira os números antes de enviar</p>
        <div className="flex shrink-0 items-center gap-2">
          <a href={`/api/ia/pptx?id=${encodeURIComponent(r.r.id)}`} className={botao}>PowerPoint</a>
          <a href={`/api/ia/pptx?id=${encodeURIComponent(r.r.id)}&destino=slides`} target="_blank" rel="noopener" className={botao}>Google Apresentações</a>
          <BotaoImprimir />
        </div>
      </div>
      <p className="-mt-2 mb-4 text-right text-[11px] text-tinta-3 print:hidden">No PDF, desmarque “Cabeçalhos e rodapés” na janela de impressão.</p>
      <div className="relatorio-capa hidden items-end justify-between border-b-2 border-livestream pb-3 mb-5 print:flex">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-vitrine.svg" alt="Vitrine Live" className="h-9 w-auto" />
        <span className="text-[9pt] text-tinta-3">Gerado em {br(r.r.atualizadoEm.slice(0, 10))}</span>
      </div>
      {r.r.avisos?.length ? (
              <details className="mb-3 rounded-lg border border-alerta/40 bg-alerta/5 px-3 py-2 text-xs text-tinta-2 print:hidden">
                <summary className="cursor-pointer font-medium text-alerta">Conferência automática: {r.r.avisos.length} ponto(s) para revisar antes de enviar</summary>
                <ul className="mt-2 list-disc space-y-1 pl-4">{r.r.avisos.map((a, i) => <li key={i} className="whitespace-pre-wrap">{a}</li>)}</ul>
                {r.r.revisao ? <p className="mt-2 text-tinta-3">{r.r.revisao}</p> : null}
              </details>
            ) : null}
      <article className="rounded-2xl border border-borda bg-superficie p-6 print:border-0 print:p-0 [&_.text-sm]:text-[0.95rem]">
        <Markdown texto={r.r.conteudo} largura={660} />
      </article>
      {r.r.consultas.length > 0 && (
        <details className="mt-4 rounded-xl border border-borda bg-superficie p-4 text-sm print:hidden">
          <summary className="cursor-pointer text-tinta-2">Consultas usadas ({r.r.consultas.length})</summary>
          {r.r.consultas.map((c, i) => <pre key={i} className="mt-3 overflow-x-auto rounded-lg bg-fundo p-3 text-[11px] whitespace-pre-wrap text-tinta-2">{c}</pre>)}
        </details>
      )}
    </div>
  );
}
