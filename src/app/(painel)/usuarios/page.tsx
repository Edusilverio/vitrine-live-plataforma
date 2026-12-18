import Link from "next/link";
import { redirect } from "next/navigation";
import { CabecalhoPagina, Cartao } from "@/components/ui";
import { usuarioAtual } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";
import { emFerias, listarUsuarios } from "@/lib/auth/usuarios";
import { fmtData } from "@/lib/periodo";
import { AbasAcesso } from "./abas";
import { ListaUsuarios, type LinhaUsuario } from "./lista";
import { podeEditarAlvo } from "./regras";
import { listarPerfis } from "@/lib/auth/perfis";

export const metadata = { title: "Usuários e acessos · Vitrine Live" };

const data = (d: Date | null) =>
  d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "–";

export default async function PaginaUsuarios() {
  const eu = await usuarioAtual();
  if (!eu) redirect("/login");
  if (!pode(eu.acessos, "usuarios:gerenciar")) redirect(pode(eu.acessos, "perfis:gerenciar") ? "/usuarios/perfis" : "/sem-acesso");
  const [usuarios, perfis] = await Promise.all([listarUsuarios(), listarPerfis()]);

  const linhas: LinhaUsuario[] = usuarios.map((u) => ({
    id: u.id, nome: u.nome, email: u.email, perfil: u.perfil, perfilNome: u.perfilNome,
    diferencas: u.acessos.extras.length + u.acessos.retirados.length,
    escopo: u.grupos || u.creators ? [u.grupos?.length && `${u.grupos.length} shopping(s)/marca(s)`, u.creators?.length && `${u.creators.length} creator(s)`].filter(Boolean).join(" + ") : u.restrito ? "Nada (falta marcar)" : "Tudo",
    situacao: !u.ativo ? "bloqueado" : emFerias(u.feriasAte) ? "ferias" : u.trocarSenha ? "primeiro" : "ativo",
    feriasAte: u.feriasAte ? fmtData(u.feriasAte, false) : null,
    ultimoAcesso: u.doAmbiente ? "–" : data(u.ultimoAcesso),
    editavel: !u.doAmbiente && podeEditarAlvo(eu, u.acessos), voce: u.id === eu.id, root: u.doAmbiente,
  }));

  return (
    <>
      <CabecalhoPagina
        exportar={false}
        titulo="Usuários e acessos"
        subtitulo="Quem entra na plataforma, com qual perfil e o que cada pessoa vê."
        direita={<Link href="/usuarios/novo" className="rounded-lg bg-livestream px-4 py-2.5 font-semibold text-marca transition hover:bg-livestream-600">+ Novo usuário</Link>}
      />
      <AbasAcesso ativa="usuarios" usuarios perfis={pode(eu.acessos, "perfis:gerenciar")} />
      <Cartao>
        <ListaUsuarios linhas={linhas} perfis={perfis.map((p) => ({ id: p.id, nome: p.nome }))} />
      </Cartao>
      <p className="mt-4 text-sm text-tinta-3">
        Cada pessoa tem um perfil e, se precisar, ajustes só dela. Bloquear, excluir ou pôr em modo férias tira o acesso em até 1 minuto.
      </p>
    </>
  );
}
