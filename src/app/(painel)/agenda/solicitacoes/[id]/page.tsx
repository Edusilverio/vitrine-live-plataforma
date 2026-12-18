import Link from "next/link";
import { notFound } from "next/navigation";
import { Aviso, CabecalhoPagina, Cartao } from "@/components/ui";
import { listarEstudios, listarMarcas } from "@/lib/dados/estudios";
import { ABERTAS, br, minutosUteis, NOME_TIPO_SOL, obterSolicitacao, SLA } from "@/lib/dados/solicitacoes";
import { ListaHistorico } from "../../../usuarios/historico";
import { acessoSolicitacoes } from "../../comum";
import { COR_SOL, diaLongo } from "../../visual";
import { Decidir, Responder, Retirar } from "../formularios";

export const metadata = { title: "Solicitação · Vitrine Live" };
const fmtHora = (d: Date | null) => (d ? new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 16).replace(/(\d{4})-(\d{2})-(\d{2})T/, "$3/$2 às ") : "—");

export default async function PaginaSolicitacao({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ criada?: string }> }) {
  const { u, sol } = await acessoSolicitacoes();
  const s = await obterSolicitacao(decodeURIComponent((await params).id));
  const minha = !!s && s.solicitante.toLowerCase() === u.email.toLowerCase();
  if (!s || (!sol.aprovar && !minha)) notFound();
  const [estudios, marcas] = await Promise.all([listarEstudios(), listarMarcas()]);
  const est = (id: string) => estudios.find((e) => e.id === id)?.nome ?? "—";
  const marca = marcas.find((m) => m.id === s.marcaId)?.nome ?? "—";
  const aberta = ABERTAS.includes(s.status);
  const resta = aberta && s.vencimento ? await minutosUteis(s.vencimento) : null;
  const urgente = resta != null && resta <= SLA.urgenteH * 60;
  const decide = sol.aprovar && (s.status === "Pendente" || s.status === "Em negociação");
  const responde = minha && s.status === "Contraproposta";
  const opcoes = estudios.filter((e) => e.ativo && e.categoria !== "EXTERNO").map((e) => ({ id: e.id, nome: e.nome }));
  const linha = (k: string, v: React.ReactNode) => <div><dt className="text-xs text-tinta-3">{k}</dt><dd className="text-tinta">{v}</dd></div>;

  return (
    <div className="mx-auto max-w-[1000px] space-y-5">
      <div>
        <Link href="/agenda/solicitacoes" className="text-sm text-tinta-2 hover:text-online">← Solicitações</Link>
        <CabecalhoPagina exportar={false} titulo={`${NOME_TIPO_SOL[s.tipo]} · ${marca}`}
          subtitulo={`${diaLongo(s.data)}, ${s.inicio}–${s.fim} · ${est(s.estudioId)} · pedido por ${s.solicitanteNome || s.solicitante}`}
          direita={<span className={`rounded-md px-3 py-1.5 text-sm font-semibold ${COR_SOL[s.status]}`}>{s.status}</span>} />
      </div>
      {(await searchParams).criada && <Aviso>Pedido enviado. {s.tipo !== "CANCELAMENTO" ? "O horário está pré-reservado até a resposta." : ""} Quem aprova já recebeu o aviso.</Aviso>}
      {aberta && resta != null && (
        <Aviso tom={urgente ? "alerta" : "info"}>
          Resposta até {fmtHora(s.vencimento)} ({resta < 60 ? `${resta} min` : `${Math.floor(resta / 60)} h`} úteis). Sem resposta, o pedido expira e o horário fica livre.
        </Aviso>
      )}
      <Cartao titulo="Pedido">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {s.anterior && linha("Horário atual da live", `${br(s.anterior.data)} ${s.anterior.inicio}–${s.anterior.fim} · ${est(s.anterior.estudioId)}`)}
          {s.tipo !== "CANCELAMENTO" && linha(s.status === "Contraproposta" ? "Horário proposto pela operação" : s.tipo === "ALTERACAO" ? "Horário pedido" : "Horário", `${br(s.data)} ${s.inicio}–${s.fim} · ${est(s.estudioId)}`)}
          {s.plataformas.length > 0 && linha("Plataformas", s.plataformas.join(", "))}
          {s.accountManager && linha("Account manager", s.accountManager)}
          {s.justificativa && linha("Motivo do pedido", s.justificativa)}
          {s.observacoes && linha("Observações", s.observacoes)}
          {s.contraproposta && linha("Contraproposta", s.contraproposta)}
          {s.motivoDecisao && linha(s.status === "Em negociação" ? "Resposta à contraproposta" : "Decisão", s.motivoDecisao)}
          {s.responsavelNome && linha("Responsável", s.responsavelNome)}
          {s.liveId && linha("Live na agenda", <Link href={`/agenda/${encodeURIComponent(s.liveId)}`} className="text-online hover:underline">abrir a live</Link>)}
        </dl>
      </Cartao>
      {(decide || responde || (minha && aberta)) && (
        <Cartao titulo={decide ? "Decisão" : responde ? "Responder à contraproposta" : "Seu pedido"}>
          <div className="space-y-4">
            {decide && <Decidir id={s.id} versao={s.versao} contrapropor={sol.contrapropor && s.tipo !== "CANCELAMENTO"} estudios={opcoes}
              atual={{ estudioId: s.estudioId, data: s.data, inicio: s.inicio, fim: s.fim }} />}
            {responde && <Responder id={s.id} versao={s.versao} />}
            {minha && aberta && <Retirar id={s.id} versao={s.versao} />}
          </div>
        </Cartao>
      )}
      <Cartao titulo="Histórico"><ListaHistorico itens={s.historico} /></Cartao>
    </div>
  );
}
