import Link from "next/link";
import { redirect } from "next/navigation";
import { CabecalhoPagina, Cartao } from "@/components/ui";
import { historicoTipos, listarTiposOcorrencia } from "@/lib/dados/poslive";
import { ListaHistorico } from "../../../usuarios/historico";
import { acessoPosLive } from "../../comum";
import { EditorTipos } from "./editor";

export const metadata = { title: "Tipos de ocorrência · Vitrine Live" };

export default async function PaginaTipos() {
  const { u } = await acessoPosLive(false);
  if (!u.acessos.root && u.perfil !== "admin") redirect("/sem-acesso");
  const [tipos, historico] = await Promise.all([listarTiposOcorrencia(), historicoTipos()]);
  return (
    <div className="space-y-5">
      <div>
        <Link href="/agenda/poslive" className="text-sm text-tinta-2 hover:text-online">← Pós-live</Link>
        <CabecalhoPagina exportar={false} titulo="Tipos de ocorrência" subtitulo="Desmarque para tirar um tipo das opções. Nenhum tipo é apagado: as ocorrências antigas continuam com o nome que tinham." />
      </div>
      <EditorTipos tipos={tipos} />
      <Cartao titulo="Histórico"><ListaHistorico itens={historico} /></Cartao>
    </div>
  );
}
