import Link from "next/link";
import { notFound } from "next/navigation";
import { Aviso, CabecalhoPagina, Cartao } from "@/components/ui";
import { historicoDe, listarEstudios, listarProfissionais, NOME_FUNCAO } from "@/lib/dados/estudios";
import { ListaHistorico } from "../../usuarios/historico";
import { acessoOperacao } from "../comum";
import { EditorEstudio } from "../editores";

export const metadata = { title: "Estúdio · Vitrine Live" };

export default async function PaginaEstudio({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ criado?: string }> }) {
  const { pode } = await acessoOperacao();
  const id = decodeURIComponent((await params).id);
  const novo = id === "novo";
  const [estudios, equipe] = await Promise.all([listarEstudios(), listarProfissionais()]);
  const e = novo
    ? { id: "", nome: "", nomeCompleto: "", categoria: "PROPRIO" as const, ordem: estudios.length + 1, ativo: true, localizacao: "", montagemMin: 60, horario: [], excecoes: [] }
    : estudios.find((x) => x.id === id);
  if (!e || (novo && !pode.estudios)) notFound();
  const fixos = equipe.filter((p) => p.ativo && (p.estudios.includes("TODOS") || p.estudios.includes(e.id)));
  return (
    <div className="mx-auto max-w-[1100px] space-y-5">
      <div>
        <Link href="/estudios" className="text-sm text-tinta-2 hover:text-online">← Estúdios e equipe</Link>
        <CabecalhoPagina exportar={false} titulo={novo ? "Novo estúdio" : e.nome} subtitulo={novo ? "Cadastre os dados e o horário da semana." : e.nomeCompleto} />
      </div>
      {(await searchParams).criado && <Aviso>Estúdio criado. Ele já aparece na matriz de permissões por estúdio.</Aviso>}
      <EditorEstudio e={e} podeDados={pode.estudios} podeHorario={pode.horarios} />
      {!novo && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Cartao titulo="Equipe que atua aqui" acao={<Link href="/estudios/equipe" className="text-sm font-medium text-online hover:underline">Equipe →</Link>}>
            {fixos.length ? (
              <ul className="divide-y divide-grade">
                {fixos.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="font-medium text-tinta">{p.nome}</span>
                    <span className="text-right text-tinta-2">{p.funcoes.map((f) => NOME_FUNCAO[f]).join(", ")} · {p.vinculo === "freelancer" ? "Freelancer" : "Fixo"}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-tinta-3">Ninguém da equipe marcado para este estúdio.</p>}
          </Cartao>
          <Cartao titulo="Histórico de alterações"><ListaHistorico itens={await historicoDe("estudios", e.id)} /></Cartao>
        </div>
      )}
    </div>
  );
}
