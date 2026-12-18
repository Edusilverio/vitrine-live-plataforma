import Link from "next/link";
import { notFound } from "next/navigation";
import { CabecalhoPagina, Cartao } from "@/components/ui";
import { FUNCOES, historicoDe, listarEstudios, listarProfissionais, NOME_FUNCAO } from "@/lib/dados/estudios";
import { listarUsuarios } from "@/lib/auth/usuarios";
import { ListaHistorico } from "../../../usuarios/historico";
import { acessoOperacao } from "../../comum";
import { EditorProfissional } from "../../editores";

export const metadata = { title: "Equipe · Vitrine Live" };

export default async function PaginaProfissional({ params }: { params: Promise<{ id: string }> }) {
  const { pode } = await acessoOperacao();
  const id = decodeURIComponent((await params).id);
  const novo = id === "novo";
  const [equipe, estudios, usuarios] = await Promise.all([listarProfissionais(), listarEstudios(), pode.estudios ? listarUsuarios() : Promise.resolve([])]);
  const p = novo ? { id: "", nome: "", email: "", vinculo: "colaborador" as const, funcoes: [], estudios: [], usuario: "", ativo: true } : equipe.find((x) => x.id === id);
  if (!p || (novo && !pode.estudios)) notFound();
  return (
    <div className="mx-auto max-w-[1100px] space-y-5">
      <div>
        <Link href="/estudios/equipe" className="text-sm text-tinta-2 hover:text-online">← Equipe</Link>
        <CabecalhoPagina exportar={false} titulo={novo ? "Nova pessoa na equipe" : p.nome} subtitulo={novo ? "Fixo ou freelancer, funções e estúdios onde atua." : p.funcoes.map((f) => NOME_FUNCAO[f]).join(", ")} />
      </div>
      <EditorProfissional
        p={{ ...p, funcoes: [...p.funcoes] }}
        funcoes={FUNCOES.map((f) => ({ id: f, nome: NOME_FUNCAO[f] }))}
        estudios={estudios.filter((e) => e.ativo).map((e) => ({ id: e.id, nome: e.nome }))}
        usuarios={usuarios.filter((u) => !u.doAmbiente && u.ativo).map((u) => ({ email: u.email, nome: u.nome }))}
        pode={pode.estudios}
      />
      {!novo && <Cartao titulo="Histórico de alterações"><ListaHistorico itens={await historicoDe("profissionais", p.id)} /></Cartao>}
    </div>
  );
}
