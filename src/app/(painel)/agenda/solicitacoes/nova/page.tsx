import Link from "next/link";
import { redirect } from "next/navigation";
import { CabecalhoPagina } from "@/components/ui";
import { hojeSP } from "@/lib/dados/agenda";
import { listarEstudios, listarMarcas } from "@/lib/dados/estudios";
import { acessoSolicitacoes } from "../../comum";
import { FormSolicitarLive } from "../formularios";

export const metadata = { title: "Solicitar live · Vitrine Live" };

export default async function PaginaSolicitarLive({ searchParams }: { searchParams: Promise<{ estudio?: string; data?: string; inicio?: string; fim?: string }> }) {
  const { sol } = await acessoSolicitacoes();
  if (!sol.live) redirect("/agenda/solicitacoes");
  const sp = await searchParams;
  const [estudios, marcas] = await Promise.all([listarEstudios(), listarMarcas()]);
  const ops = estudios.filter((e) => e.ativo && e.categoria !== "EXTERNO").map((e) => ({ id: e.id, nome: e.nome }));
  const h = (x?: string) => (/^\d{2}:\d{2}$/.test(x ?? "") ? x! : "");
  const inicio = h(sp.inicio);
  return (
    <div className="mx-auto max-w-[900px] space-y-5">
      <div>
        <Link href="/agenda/solicitacoes" className="text-sm text-tinta-2 hover:text-online">← Solicitações</Link>
        <CabecalhoPagina exportar={false} titulo="Solicitar live" subtitulo="Quem gerencia a agenda aprova, recusa ou propõe outro horário. Você recebe o aviso no sininho." />
      </div>
      <FormSolicitarLive estudios={ops} marcas={marcas.filter((m) => m.ativo).map((m) => ({ id: m.id, nome: m.nome, accountManager: m.accountManager }))}
        inicial={{ estudioId: ops.some((e) => e.id === sp.estudio) ? sp.estudio! : "", data: /^\d{4}-\d{2}-\d{2}$/.test(sp.data ?? "") ? sp.data! : hojeSP(),
          inicio, fim: h(sp.fim) || (inicio ? `${String((Number(inicio.slice(0, 2)) + 3) % 24).padStart(2, "0")}${inicio.slice(2)}` : "") }} />
    </div>
  );
}
