import type { Periodo } from "@/lib/periodo";
import { fmtData, hojeSP } from "@/lib/periodo";
import { FiltroPeriodo } from "./filtro-periodo";
import { FiltroGrupo } from "./filtro-grupo";
import type { FiltroGrupo as Filtro } from "@/lib/dados/escopo";
import { Aviso, CabecalhoPagina } from "./ui";

/** Cabeçalho comum das páginas de análise: título, filtro de período, base de comparação e aviso de maturação. */
export function CabecalhoAnalise({ titulo, subtitulo, periodo, direita, comparacao = true, filtro, semValores = false }: {
  titulo: string; subtitulo?: React.ReactNode; periodo: Periodo; direita?: React.ReactNode;
  /** Filtro de shopping/marca (de escopoPagina). */
  filtro?: Filtro;
  /** Usuário sem acesso a valores em R$: mostra o aviso. */
  semValores?: boolean;
  /** false nas páginas sem variações (▲▼). */
  comparacao?: boolean;
}) {
  // GMV atribuído amadurece por ~7 dias: avisa quando o período chega perto de hoje.
  const limite = new Date(hojeSP() + "T12:00:00Z");
  limite.setUTCDate(limite.getUTCDate() - 7);
  const amadurecendo = periodo.ate >= limite.toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      <CabecalhoPagina titulo={titulo} subtitulo={subtitulo} direita={direita} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <FiltroPeriodo de={periodo.de} ate={periodo.ate} preset={periodo.preset} />
          {filtro && <FiltroGrupo filtro={filtro} />}
        </div>
        {comparacao && <p className="num text-sm text-tinta-2">
          <span className="text-tinta-3">Variações (▲▼) comparadas a</span> {fmtData(periodo.anteriorDe, false)} – {fmtData(periodo.anteriorAte)}
        </p>}
      </div>
      {filtro?.valor && (
        <p className="hidden text-sm text-tinta-2 print:block">Shopping ou marca: <b>{filtro.opcoes.find((o) => o.valor === filtro.valor)?.rotulo}</b></p>
      )}
      {semValores && <Aviso>Valores em R$ não fazem parte do seu acesso: aparecem como “–”.</Aviso>}
      {amadurecendo && !semValores && (
        <Aviso>
          O GMV atribuído de lives dos últimos 7 dias ainda pode subir (conta compras feitas depois da live). Compare períodos fechados para conclusões finais.
        </Aviso>
      )}
    </div>
  );
}
