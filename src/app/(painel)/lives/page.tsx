import type { Metadata } from "next";
import Link from "next/link";
import { exigirPermissao } from "@/lib/auth/sessao";
import { lives } from "@/lib/dados/macro";
import { escopoPagina } from "@/lib/dados/escopo";
import { div, fmt } from "@/lib/formato";
import { lerPeriodo, qsPeriodo } from "@/lib/periodo";
import { FiltroPeriodo } from "@/components/filtro-periodo";
import { FiltroGrupo } from "@/components/filtro-grupo";
import { CabecalhoPagina, Cartao, MiniKpi } from "@/components/ui";
import { TabelaDados } from "@/components/tabela-dados";

export const metadata: Metadata = { title: "Lives" };

export default async function PaginaLives({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const usuario = await exigirPermissao("macro:ver");
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const creator = typeof sp.creator === "string" && sp.creator ? sp.creator : null;
  const { escopo, filtro } = await escopoPagina(usuario, sp);
  const todas = await lives(periodo, escopo);
  const lista = creator ? todas.filter((l) => l.creator === creator) : todas;

  const linhas = lista.map((l) => ({
    titulo: l.titulo || "(sem título)",
    nome: l.nome,
    creator: l.creator,
    data: l.data,
    inicio: l.inicio,
    horas: l.duracao_s / 3600,
    gmv: l.gmv,
    gmv_hora: div(l.gmv, l.duracao_s / 3600),
    pedidos: l.pedidos,
    clientes: l.clientes,
    espectadores: l.espectadores,
    conversao: div(l.clientes, l.espectadores),
    ctr: div(l.cliques_produto, l.visualizacoes),
    ctor: div(l.pedidos, l.cliques_produto),
    tempo_medio: l.duracao_media_s,
    novos_seguidores: l.novos_seguidores,
    produtos: l.produtos,
    room_id: l.room_id,
  }));

  const gmv = lista.reduce((s, l) => s + l.gmv, 0);
  const horas = lista.reduce((s, l) => s + l.duracao_s, 0) / 3600;
  const semVenda = lista.filter((l) => l.gmv === 0).length;
  const curtas = lista.filter((l) => l.duracao_s < 30 * 60).length;
  const nomeCreator = creator ? (lista[0]?.nome ?? creator) : null;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <CabecalhoPagina
        titulo={nomeCreator ? `Lives · ${nomeCreator}` : "Lives"}
        subtitulo={<>Cada transmissão do período · <span className="num">{periodo.rotulo}</span></>}
        direita={creator ? (
          <Link href={`/lives?${qsPeriodo(periodo)}`} className="rounded-lg border border-borda bg-superficie px-3 py-1.5 text-sm font-medium text-online hover:bg-fundo">
            ✕ Remover filtro de creator
          </Link>
        ) : undefined}
      />
      <div className="flex flex-wrap items-center gap-3">
        <FiltroPeriodo de={periodo.de} ate={periodo.ate} preset={periodo.preset} />
        <FiltroGrupo filtro={filtro} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MiniKpi rotulo="Lives" valor={lista.length} formato="int" />
        <MiniKpi rotulo="GMV atribuído" valor={gmv} formato="brl" />
        <MiniKpi rotulo="GMV por hora" valor={div(gmv, horas)} formato="brl" />
        <MiniKpi rotulo="Lives sem venda" valor={semVenda} formato="int" ajuda="GMV atribuído igual a zero" />
        <MiniKpi rotulo="Lives com menos de 30 min" valor={curtas} formato="int" ajuda="Normalmente testes ou quedas de transmissão" />
      </div>

      <Cartao titulo="Todas as lives" subtitulo={`${fmt(lista.length, "int")} lives. Busque por título ou creator; clique no cabeçalho para ordenar.`}>
        <TabelaDados
          linhas={linhas}
          busca={["titulo", "nome", "creator", "room_id"]}
          ordemInicial={{ chave: "data", desc: true }}
          subtituloLinha="nome"
          colunas={[
            { chave: "titulo", rotulo: "Live", formato: "texto", fixa: true },
            { chave: "data", rotulo: "Data", formato: "data" },
            { chave: "inicio", rotulo: "Início", formato: "texto" },
            { chave: "horas", rotulo: "Duração", formato: "horas" },
            { chave: "gmv", rotulo: "GMV", formato: "brl", barra: true },
            { chave: "gmv_hora", rotulo: "GMV/hora", formato: "brl" },
            { chave: "pedidos", rotulo: "Pedidos", formato: "int" },
            { chave: "espectadores", rotulo: "Espectadores", formato: "int" },
            { chave: "conversao", rotulo: "Conversão", formato: "pct2" },
            { chave: "ctr", rotulo: "CTR", formato: "pct" },
            { chave: "ctor", rotulo: "CTOR", formato: "pct" },
            { chave: "tempo_medio", rotulo: "Tempo médio", formato: "seg" },
            { chave: "novos_seguidores", rotulo: "Seguidores", formato: "int" },
            { chave: "produtos", rotulo: "Produtos", formato: "int" },
          ]}
        />
      </Cartao>
    </div>
  );
}
