import Link from "next/link";
import { notFound } from "next/navigation";
import { CabecalhoPagina, Cartao } from "@/components/ui";
import { agrupar, listarContas } from "@/lib/dados/contas";
import { historicoDe, listarMarcas, listarProfissionais } from "@/lib/dados/estudios";
import { ListaHistorico } from "../../../usuarios/historico";
import { acessoOperacao } from "../../comum";
import { EditorMarca } from "../../editores";
import { sugerirGrupo } from "../sugestao";

export const metadata = { title: "Marca · Vitrine Live" };

export default async function PaginaMarca({ params }: { params: Promise<{ id: string }> }) {
  const { pode } = await acessoOperacao();
  const id = decodeURIComponent((await params).id);
  const novo = id === "novo";
  const [marcas, equipe, grupos] = await Promise.all([listarMarcas(), listarProfissionais(), listarContas().then(agrupar)]);
  const m = novo ? { id: "", nome: "", grupo: "", accountManager: "", frequenciaSemanal: null, duracaoMin: null, ativo: true, observacoes: "" } : marcas.find((x) => x.id === id);
  if (!m || (novo && !pode.marcas)) notFound();
  const ams = equipe.filter((p) => p.ativo && p.funcoes.includes("ACCOUNT_MANAGER")).map((p) => ({ id: p.id, nome: p.nome }));
  if (m.accountManager && !ams.some((a) => a.id === m.accountManager)) {
    const p = equipe.find((x) => x.id === m.accountManager);
    if (p) ams.push({ id: p.id, nome: `${p.nome} (sem a função)` });
  }
  return (
    <div className="mx-auto max-w-[1100px] space-y-5">
      <div>
        <Link href="/estudios/marcas" className="text-sm text-tinta-2 hover:text-online">← Marcas</Link>
        <CabecalhoPagina exportar={false} titulo={novo ? "Nova marca" : m.nome} subtitulo="Marca da agenda e a ligação dela com os resultados do TikTok." />
      </div>
      <EditorMarca m={m} grupos={grupos.map((g) => ({ chave: g.chave, nome: g.nome, segmento: g.segmento, contas: g.contas.length }))} ams={ams} sugestao={m.nome ? sugerirGrupo(m.nome, grupos) : ""} pode={pode.marcas} />
      {!ams.length && <p className="text-sm text-tinta-3">Para escolher o account manager, marque a função “Account manager” na equipe.</p>}
      {!novo && <Cartao titulo="Histórico de alterações"><ListaHistorico itens={await historicoDe("marcas", m.id)} /></Cartao>}
    </div>
  );
}
