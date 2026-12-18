import Link from "next/link";
import { CabecalhoPagina, Cartao } from "@/components/ui";
import { hojeSP } from "@/lib/dados/agenda";
import { acessoAgenda } from "../comum";
import { opcoesLive } from "../dados-tela";
import { EditorLive } from "../editor";

export const metadata = { title: "Nova live · Vitrine Live" };

export default async function PaginaNovaLive({ searchParams }: { searchParams: Promise<{ estudio?: string; data?: string; inicio?: string; fim?: string }> }) {
  const acesso = await acessoAgenda();
  const sp = await searchParams;
  const op = await opcoesLive(acesso.cadastrarEm);
  const estudioId = op.estudios.some((e) => e.id === sp.estudio) ? sp.estudio! : "";
  const inicio = /^\d{2}:\d{2}$/.test(sp.inicio ?? "") ? sp.inicio! : "";
  const fim = /^\d{2}:\d{2}$/.test(sp.fim ?? "") ? sp.fim! : inicio ? `${String((Number(inicio.slice(0, 2)) + 3) % 24).padStart(2, "0")}${inicio.slice(2)}` : "";
  const data = /^\d{4}-\d{2}-\d{2}$/.test(sp.data ?? "") ? sp.data! : hojeSP();
  return (
    <div className="mx-auto max-w-[900px] space-y-5">
      <div>
        <Link href={`/agenda?v=dia&d=${data}`} className="text-sm text-tinta-2 hover:text-online">← Agenda</Link>
        <CabecalhoPagina exportar={false} titulo="Nova live" subtitulo="A agenda confere expediente, montagem e conflitos antes de gravar." />
      </div>
      {op.estudios.length ? (
        <EditorLive pode op={op} l={{ id: "", versao: "", tipo: "LIVE", estudioId, data, inicio, fim, marcaId: "", descricao: "", plataformas: ["TikTok Shop"], status: "Planejada",
          accountManager: "", observacoes: "", liveSeller: "", especialista: "", moderador: "", tecnicoAV: "" }} />
      ) : <Cartao><p className="text-sm text-tinta-2">Seu acesso não permite cadastrar lives em nenhum estúdio.</p></Cartao>}
    </div>
  );
}
