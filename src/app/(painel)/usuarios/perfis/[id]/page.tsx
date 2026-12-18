import Link from "next/link";
import { notFound } from "next/navigation";
import { Aviso, CabecalhoPagina, Cartao } from "@/components/ui";
import { exigirPermissao } from "@/lib/auth/sessao";
import { historicoPerfil, obterPerfil } from "@/lib/auth/perfis";
import { contarPorPerfil } from "@/lib/auth/usuarios";
import { dadosTelaAcesso } from "../../dados-tela";
import { ListaHistorico } from "../../historico";
import { EditorPerfil } from "../editor";

export const metadata = { title: "Perfil de acesso · Vitrine Live" };

export default async function PaginaPerfil({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ criado?: string }> }) {
  const eu = await exigirPermissao("perfis:gerenciar");
  const id = decodeURIComponent((await params).id);
  const novo = id === "novo";
  const p = novo ? { id: "", nome: "", descricao: "", restrito: false, chaves: ["macro:ver"], padrao: false } : await obterPerfil(id);
  if (!p) notFound();
  const [tela, contagem, historico] = await Promise.all([dadosTelaAcesso(eu, true), contarPorPerfil(), novo ? [] : historicoPerfil(id)]);
  const usuarios = contagem[p.id] ?? 0;
  return (
    <div className="mx-auto max-w-[1280px] space-y-5">
      <div>
        <Link href="/usuarios/perfis" className="text-sm text-tinta-2 hover:text-online">← Perfis de acesso</Link>
        <CabecalhoPagina exportar={false} titulo={novo ? "Novo perfil" : p.nome} subtitulo={novo ? "Comece pelo nome; depois ligue as permissões." : `${usuarios} usuário(s) com este perfil${p.padrao ? " · perfil que vem com o sistema" : ""}`} />
      </div>
      {(await searchParams).criado && <Aviso>Perfil criado. Ele já aparece na escolha de perfil dos usuários.</Aviso>}
      <EditorPerfil p={p} estudios={tela.opcoesEstudios} podeMexer={tela.podeMexer} usuarios={usuarios} />
      {!novo && <Cartao titulo="Histórico de alterações"><ListaHistorico itens={historico} /></Cartao>}
    </div>
  );
}
