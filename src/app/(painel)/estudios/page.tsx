import Link from "next/link";
import { CabecalhoPagina, Cartao } from "@/components/ui";
import { listarEstudios, listarProfissionais, NOME_CATEGORIA, NOME_DIA, type Categoria } from "@/lib/dados/estudios";
import { AbasOperacao, acessoOperacao, linkPrimario, pilula } from "./comum";

export const metadata = { title: "Estúdios e equipe · Vitrine Live" };

export default async function PaginaEstudios() {
  const { pode } = await acessoOperacao();
  const [estudios, equipe] = await Promise.all([listarEstudios(), listarProfissionais()]);
  const grupos = (["PROPRIO", "SHOPPING", "EXTERNO"] as Categoria[]).map((c) => ({ c, itens: estudios.filter((e) => e.categoria === c) })).filter((g) => g.itens.length);
  return (
    <>
      <CabecalhoPagina exportar={false} titulo="Estúdios e equipe" subtitulo="Onde as lives acontecem, em que horários e com quem."
        direita={pode.estudios && <Link href="/estudios/novo" className={linkPrimario}>+ Novo estúdio</Link>} />
      <AbasOperacao ativa="estudios" />
      <div className="space-y-6">
        {grupos.map(({ c, itens }) => (
          <section key={c} aria-labelledby={`cat-${c}`}>
            <h2 id={`cat-${c}`} className="mb-3 text-xs font-medium tracking-[0.16em] text-tinta-3 uppercase">{NOME_CATEGORIA[c]} · {itens.length}</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {itens.map((e) => {
                const fixos = equipe.filter((p) => p.ativo && (p.estudios.includes("TODOS") || p.estudios.includes(e.id))).length;
                const slots = Math.max(0, ...e.horario.map((h) => h.slots));
                return (
                  <Cartao key={e.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-semibold text-online">{e.nome}</h3>
                        <p className="truncate text-sm text-tinta-2">{e.nomeCompleto !== e.nome ? e.nomeCompleto : NOME_CATEGORIA[e.categoria]}</p>
                      </div>
                      {pilula(e.ativo)}
                    </div>
                    <div className="mt-3 grid grid-cols-7 gap-1" aria-label="Dias de funcionamento">
                      {(["SEG", "TER", "QUA", "QUI", "SEX", "SAB", "DOM"] as const).map((d) => {
                        const h = e.horario.find((x) => x.dia === d);
                        return (
                          <div key={d} title={h ? `${NOME_DIA[d]}: ${h.abertura}–${h.fechamento}, ${h.slots} slot(s) de 3 h` : `${NOME_DIA[d]}: fechado`}
                            className={"rounded-md py-1 text-center text-[11px] font-medium " + (h ? "bg-realce text-online" : "bg-fundo text-tinta-3 line-through")}>
                            {NOME_DIA[d].slice(0, 3)}
                          </div>
                        );
                      })}
                    </div>
                    <p className="num mt-3 text-xs text-tinta-3">
                      {e.horario.length ? `${e.horario[0].abertura}–${e.horario[0].fechamento} · até ${slots} slot(s) de 3 h por dia` : "Sem horário fixo (agenda sob demanda)"}
                      {" · "}{fixos} na equipe{e.excecoes.length ? ` · ${e.excecoes.length} exceção(ões)` : ""}
                    </p>
                    <div className="mt-3 text-right">
                      <Link href={`/estudios/${e.id}`} className="text-sm font-medium text-online hover:underline">{pode.estudios || pode.horarios ? "Editar" : "Ver"}</Link>
                    </div>
                  </Cartao>
                );
              })}
            </div>
          </section>
        ))}
        {!estudios.length && <Cartao><p className="text-sm text-tinta-2">Nenhum estúdio cadastrado.</p></Cartao>}
      </div>
    </>
  );
}
