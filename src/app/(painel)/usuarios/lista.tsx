"use client";

import Link from "next/link";
import { useState } from "react";

export type LinhaUsuario = {
  id: string; nome: string; email: string; perfil: string; perfilNome: string; diferencas: number; escopo: string;
  situacao: "ativo" | "bloqueado" | "ferias" | "primeiro"; feriasAte: string | null; ultimoAcesso: string; editavel: boolean; voce: boolean; root: boolean;
};

const SITUACAO = {
  ativo: <span className="rounded-full bg-bom/10 px-2.5 py-1 text-xs font-medium text-bom">Ativo</span>,
  bloqueado: <span className="rounded-full bg-critico/10 px-2.5 py-1 text-xs font-medium text-critico">Bloqueado</span>,
  primeiro: <span className="rounded-full bg-amarelo-store px-2.5 py-1 text-xs font-medium text-[#6b4a00] dark:bg-[#3a2c0a] dark:text-amarelo-friend">Aguardando 1º acesso</span>,
};

/** Lista de usuários com busca e filtro por perfil e situação. */
export function ListaUsuarios({ linhas, perfis }: { linhas: LinhaUsuario[]; perfis: { id: string; nome: string }[] }) {
  const [busca, setBusca] = useState("");
  const [perfil, setPerfil] = useState("");
  const [situacao, setSituacao] = useState("");
  const f = busca.trim().toLowerCase();
  const vis = linhas.filter((l) => (!f || l.nome.toLowerCase().includes(f) || l.email.includes(f)) && (!perfil || l.perfil === perfil) && (!situacao || l.situacao === situacao));
  const sel = "rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-tinta";
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou e-mail" aria-label="Buscar usuário" className={sel + " w-full max-w-72"} />
        <select value={perfil} onChange={(e) => setPerfil(e.target.value)} aria-label="Filtrar por perfil" className={sel}>
          <option value="">Todos os perfis</option>
          {perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
        <select value={situacao} onChange={(e) => setSituacao(e.target.value)} aria-label="Filtrar por situação" className={sel}>
          <option value="">Todas as situações</option>
          <option value="ativo">Ativos</option>
          <option value="primeiro">Aguardando 1º acesso</option>
          <option value="ferias">Em férias</option>
          <option value="bloqueado">Bloqueados</option>
        </select>
        <span className="num ml-auto text-sm text-tinta-3">{vis.length} de {linhas.length}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-borda text-[11px] tracking-wider text-tinta-3 uppercase">
            <tr>
              <th className="py-2.5 pr-4 font-medium">Nome</th>
              <th className="py-2.5 pr-4 font-medium">Perfil</th>
              <th className="hidden py-2.5 pr-4 font-medium md:table-cell">O que vê</th>
              <th className="py-2.5 pr-4 font-medium">Situação</th>
              <th className="hidden py-2.5 pr-4 font-medium lg:table-cell">Último acesso</th>
              <th className="py-2.5 font-medium"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borda">
            {vis.map((u) => (
              <tr key={u.id} className="align-middle">
                <td className="py-3 pr-4">
                  <span className="font-medium text-tinta">{u.nome}</span>
                  {u.voce && <span className="ml-2 text-xs text-tinta-3">(você)</span>}
                  <div className="mt-0.5 text-xs break-all text-tinta-2">{u.email}</div>
                </td>
                <td className="py-3 pr-4">
                  {u.perfilNome}
                  {u.diferencas > 0 && <span className="ml-1.5 rounded bg-fundo px-1.5 py-0.5 text-[11px] text-tinta-2" title="Permissões diferentes do perfil">+{u.diferencas} ajuste(s)</span>}
                </td>
                <td className="hidden py-3 pr-4 text-tinta-2 md:table-cell">{u.escopo}</td>
                <td className="py-3 pr-4">
                  {u.situacao === "ferias"
                    ? <span className="rounded-full bg-purple-baby px-2.5 py-1 text-xs font-medium text-[#3b3d73] dark:bg-[#26284a] dark:text-purple-baby">Férias até {u.feriasAte}</span>
                    : SITUACAO[u.situacao]}
                </td>
                <td className="num hidden py-3 pr-4 text-tinta-2 lg:table-cell">{u.ultimoAcesso}</td>
                <td className="py-3 text-right">
                  {u.root ? <span className="text-xs text-tinta-3" title="Definido no servidor; não é editável pela tela">Root</span>
                    : <Link href={`/usuarios/${encodeURIComponent(u.id)}`} className="font-medium text-online hover:underline">{u.editavel ? "Editar" : "Ver"}</Link>}
                </td>
              </tr>
            ))}
            {!vis.length && <tr><td colSpan={6} className="py-6 text-center text-tinta-3">Nenhum usuário com esses filtros.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
