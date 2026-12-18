import Link from "next/link";
import { Suspense } from "react";
import { CabecalhoPagina } from "@/components/ui";
import { hojeSP, lerPeriodo, somarDias } from "@/lib/dados/agenda";
import { listarEstudios, listarFeriados, listarMarcas } from "@/lib/dados/estudios";
import { linkPrimario } from "../estudios/comum";
import { acessoSolicitacoes } from "./comum";
import { FiltrosAgenda, type Visao } from "./filtros";
import { br } from "./visual";
import { Legenda, VisaoDia, VisaoLista, VisaoSemana, type Contexto } from "./visoes";

export const metadata = { title: "Agenda · Vitrine Live" };

const segunda = (d: string) => somarDias(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));

export default async function PaginaAgenda({ searchParams }: { searchParams: Promise<{ v?: string; d?: string; e?: string; c?: string }> }) {
  const acesso = await acessoSolicitacoes();
  const sp = await searchParams;
  const visao: Visao = sp.v === "dia" || sp.v === "lista" ? sp.v : "semana";
  const hoje = hojeSP();
  const data = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : hoje;
  const [de, ate] = visao === "dia" ? [data, data] : visao === "semana" ? [segunda(data), somarDias(segunda(data), 6)] : [data, somarDias(data, 29)];
  const passo = visao === "dia" ? 1 : visao === "semana" ? 7 : 30;

  const [todos, marcas, feriados, periodo] = await Promise.all([listarEstudios(), listarMarcas(), listarFeriados(), lerPeriodo(de, ate)]);
  const ativos = todos.filter((e) => e.ativo);
  const estudios = sp.e ? ativos.filter((e) => e.id === sp.e) : ativos;
  const porId = new Map(marcas.map((m) => [m.id, m.nome]));
  const c: Contexto = {
    estudios, itens: periodo.itens, bloqueios: periodo.bloqueios, reservas: periodo.reservas, feriados, hoje, canceladas: sp.c === "1", slots: acesso.slots,
    cadastrarEm: acesso.cadastrarEm, solicitarEm: (e) => acesso.sol.live && e.ativo && e.categoria !== "EXTERNO",
    nomeMarca: (x) => porId.get(x.marcaId) || x.descricao || (x.tipo === "SLOT" ? "Slot disponível" : "Sem marca"),
  };
  const podeCadastrar = ativos.some(acesso.cadastrarEm);
  const titulo = visao === "dia" ? br(data) : `${br(de)} a ${br(ate)}`;

  return (
    <>
      <CabecalhoPagina exportar={false} titulo="Agenda" subtitulo={`Lives, compromissos e bloqueios dos estúdios · ${titulo}`}
        direita={<div className="flex flex-wrap gap-2">
          {acesso.sol.algum && <Link href="/agenda/solicitacoes" className="rounded-lg border border-borda bg-superficie px-4 py-2.5 font-medium text-tinta transition hover:bg-fundo">Solicitações</Link>}
          <Link href={`/agenda/tiktok?m=${data.slice(0, 7)}`} className="rounded-lg border border-borda bg-superficie px-4 py-2.5 font-medium text-tinta transition hover:bg-fundo">Agenda × TikTok</Link>
          {acesso.bloquear && <Link href={`/agenda/bloqueio/novo?data=${data}${sp.e ? `&estudio=${sp.e}` : ""}`} className="rounded-lg border border-borda bg-superficie px-4 py-2.5 font-medium text-tinta transition hover:bg-fundo">Bloquear horário</Link>}
          {podeCadastrar ? <Link href={`/agenda/nova?data=${data}${sp.e ? `&estudio=${sp.e}` : ""}`} className={linkPrimario}>+ Nova live</Link>
            : acesso.sol.live && <Link href={`/agenda/solicitacoes/nova?data=${data}${sp.e ? `&estudio=${sp.e}` : ""}`} className={linkPrimario}>+ Solicitar live</Link>}
        </div>} />
      <Suspense>
        <FiltrosAgenda visao={visao} data={data} anterior={somarDias(data, -passo)} proxima={somarDias(data, passo)} hoje={hoje}
          estudios={ativos.map((e) => ({ id: e.id, nome: e.nome }))} estudio={sp.e ?? ""} canceladas={c.canceladas} />
      </Suspense>
      {visao === "dia" && <VisaoDia c={c} dia={data} />}
      {visao === "semana" && <VisaoSemana c={c} dias={Array.from({ length: 7 }, (_, i) => somarDias(de, i))} />}
      {visao === "lista" && <VisaoLista c={c} de={de} ate={ate} />}
      <Legenda slots={acesso.slots} />
    </>
  );
}
