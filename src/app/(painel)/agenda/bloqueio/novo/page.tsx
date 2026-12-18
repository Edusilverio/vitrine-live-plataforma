import Link from "next/link";
import { redirect } from "next/navigation";
import { CabecalhoPagina } from "@/components/ui";
import { hojeSP } from "@/lib/dados/agenda";
import { listarEstudios } from "@/lib/dados/estudios";
import { acessoAgenda } from "../../comum";
import { EditorBloqueio } from "../../editor";

export const metadata = { title: "Bloquear horário · Vitrine Live" };

export default async function PaginaNovoBloqueio({ searchParams }: { searchParams: Promise<{ estudio?: string; data?: string }> }) {
  const acesso = await acessoAgenda();
  if (!acesso.bloquear) redirect("/agenda");
  const sp = await searchParams;
  const estudios = (await listarEstudios()).filter((e) => e.ativo);
  const data = /^\d{4}-\d{2}-\d{2}$/.test(sp.data ?? "") ? sp.data! : hojeSP();
  return (
    <div className="mx-auto max-w-[700px] space-y-5">
      <div>
        <Link href={`/agenda?v=dia&d=${data}`} className="text-sm text-tinta-2 hover:text-online">← Agenda</Link>
        <CabecalhoPagina exportar={false} titulo="Bloquear horário" subtitulo="O horário bloqueado não recebe lives." />
      </div>
      <EditorBloqueio pode estudios={estudios.map((e) => ({ id: e.id, nome: e.nome }))}
        b={{ id: "", estudioId: estudios.some((e) => e.id === sp.estudio) ? sp.estudio! : "", data, inicio: "", fim: "", motivo: "" }} />
    </div>
  );
}
