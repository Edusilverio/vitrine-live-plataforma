import Link from "next/link";
import { CabecalhoPagina } from "@/components/ui";
import { exigirPermissao } from "@/lib/auth/sessao";
import { expandir } from "@/lib/auth/papeis";
import { EditorUsuario } from "../formularios";
import { opcoesGrupos } from "../grupos";
import { dadosTelaAcesso } from "../dados-tela";

export const metadata = { title: "Novo usuário · Vitrine Live" };

export default async function PaginaNovoUsuario() {
  const eu = await exigirPermissao("usuarios:gerenciar");
  const tela = await dadosTelaAcesso(eu);
  const inicial = tela.perfis.find((p) => p.id === "operacao") ?? tela.perfis[0];
  return (
    <div className="mx-auto max-w-[1280px]">
      <Link href="/usuarios" className="text-sm text-tinta-2 hover:text-online">← Usuários e acessos</Link>
      <CabecalhoPagina exportar={false} titulo="Novo usuário" subtitulo="O sistema gera uma senha provisória; no primeiro acesso a pessoa cria a própria (ou entra com o Google)." />
      <EditorUsuario
        modo="novo"
        u={{ id: "", nome: "", email: "", perfil: inicial.id, ativo: true, feriasAte: null, grupos: null, creators: null, chaves: [...expandir(inicial.chaves, tela.ids)] }}
        perfis={tela.opcoesPerfis}
        estudios={tela.opcoesEstudios}
        grupos={await opcoesGrupos()}
        podeMexer={tela.podeMexer}
        amanha=""
      />
    </div>
  );
}
