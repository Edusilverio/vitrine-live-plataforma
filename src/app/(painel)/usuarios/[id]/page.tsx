import Link from "next/link";
import { notFound } from "next/navigation";
import { Aviso, CabecalhoPagina, Cartao } from "@/components/ui";
import { exigirPermissao } from "@/lib/auth/sessao";
import { emFerias, obterCadastro } from "@/lib/auth/usuarios";
import { hojeSP } from "@/lib/periodo";
import { BotaoExcluir, EditorUsuario, FormRedefinirSenha } from "../formularios";
import { opcoesGrupos } from "../grupos";
import { chavesConcretas, dadosTelaAcesso } from "../dados-tela";
import { ListaHistorico } from "../historico";
import { podeEditarAlvo } from "../regras";

export const metadata = { title: "Editar usuário · Vitrine Live" };

export default async function PaginaEditarUsuario({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirPermissao("usuarios:gerenciar");
  const id = decodeURIComponent((await params).id);
  const u = await obterCadastro(id);
  if (!u) notFound();
  const ehVoce = u.id === eu.id;
  const d = new Date(hojeSP() + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1);
  const amanha = d.toISOString().slice(0, 10);
  const editavel = podeEditarAlvo(eu, u.acessos);
  const voltar = <Link href="/usuarios" className="text-sm text-tinta-2 hover:text-online">← Usuários e acessos</Link>;
  if (!editavel && !ehVoce) {
    return (
      <div className="max-w-3xl space-y-5">
        {voltar}
        <CabecalhoPagina exportar={false} titulo={u.nome} subtitulo={`${u.email} · ${u.perfilNome}`} />
        <Aviso tom="alerta">Esta pessoa gerencia usuários. Só quem tem a permissão “Gerenciar administradores” pode alterar o acesso dela.</Aviso>
        <Cartao titulo="Histórico de alterações"><ListaHistorico itens={u.historico} /></Cartao>
      </div>
    );
  }
  const tela = await dadosTelaAcesso(eu);

  return (
    <div className="mx-auto max-w-[1280px] space-y-5">
      <div>
        {voltar}
        <CabecalhoPagina exportar={false} titulo={u.nome} subtitulo={`${u.email} · ${u.perfilNome}`} />
      </div>
      <EditorUsuario
        modo="editar"
        u={{
          id: u.id, nome: u.nome, email: u.email, perfil: u.perfil, ativo: u.ativo, feriasAte: emFerias(u.feriasAte) ? u.feriasAte : null,
          grupos: u.grupos, creators: u.creators, chaves: chavesConcretas(u.acessos, tela.ids),
        }}
        perfis={tela.opcoesPerfis}
        estudios={tela.opcoesEstudios}
        grupos={await opcoesGrupos()}
        podeMexer={tela.podeMexer}
        ehVoce={ehVoce}
        amanha={amanha}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Cartao titulo="Histórico de alterações"><ListaHistorico itens={u.historico} /></Cartao>
        <div className="space-y-5">
          <Cartao titulo="Senha"><FormRedefinirSenha id={u.id} /></Cartao>
          {!ehVoce && (
            <Cartao titulo="Excluir">
              <p className="mb-3 text-sm text-tinta-2">Apaga o cadastro. Para só suspender, desligue &quot;Acesso ativo&quot; acima.</p>
              <BotaoExcluir id={u.id} nome={u.nome} />
            </Cartao>
          )}
        </div>
      </div>
    </div>
  );
}
