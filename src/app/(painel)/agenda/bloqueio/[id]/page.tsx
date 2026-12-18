import Link from "next/link";
import { notFound } from "next/navigation";
import { CabecalhoPagina } from "@/components/ui";
import { obterBloqueio } from "@/lib/dados/agenda";
import { listarEstudios } from "@/lib/dados/estudios";
import { acessoAgenda } from "../../comum";
import { EditorBloqueio } from "../../editor";
import { br } from "../../visual";

export const metadata = { title: "Bloqueio · Vitrine Live" };

export default async function PaginaBloqueio({ params }: { params: Promise<{ id: string }> }) {
  const acesso = await acessoAgenda();
  const b = await obterBloqueio(decodeURIComponent((await params).id));
  if (!b) notFound();
  const estudios = await listarEstudios();
  return (
    <div className="mx-auto max-w-[700px] space-y-5">
      <div>
        <Link href={`/agenda?v=dia&d=${b.data}`} className="text-sm text-tinta-2 hover:text-online">← Agenda de {br(b.data)}</Link>
        <CabecalhoPagina exportar={false} titulo="Bloqueio" subtitulo={`${estudios.find((e) => e.id === b.estudioId)?.nome ?? "Estúdio"} · ${br(b.data)}, ${b.inicio}–${b.fim}${b.criadoPor ? ` · por ${b.criadoPor}` : ""}`} />
      </div>
      <EditorBloqueio pode={acesso.bloquear} estudios={estudios.filter((e) => e.ativo || e.id === b.estudioId).map((e) => ({ id: e.id, nome: e.nome }))}
        b={{ id: b.id, estudioId: b.estudioId, data: b.data, inicio: b.inicio, fim: b.fim, motivo: b.motivo }} />
    </div>
  );
}
