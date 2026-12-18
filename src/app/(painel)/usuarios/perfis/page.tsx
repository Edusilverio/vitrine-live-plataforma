import Link from "next/link";
import { CabecalhoPagina, Cartao } from "@/components/ui";
import { exigirPermissao } from "@/lib/auth/sessao";
import { AREAS, pode } from "@/lib/auth/papeis";
import { listarPerfis } from "@/lib/auth/perfis";
import { contarPorPerfil } from "@/lib/auth/usuarios";
import { AbasAcesso } from "../abas";

export const metadata = { title: "Perfis de acesso · Vitrine Live" };

export default async function PaginaPerfis() {
  const eu = await exigirPermissao("perfis:gerenciar");
  const [perfis, contagem] = await Promise.all([listarPerfis(), contarPorPerfil()]);
  return (
    <>
      <CabecalhoPagina
        exportar={false}
        titulo="Usuários e acessos"
        subtitulo="Perfis são modelos de acesso: mudar um perfil muda todos os usuários dele."
        direita={<Link href="/usuarios/perfis/novo" className="rounded-lg bg-livestream px-4 py-2.5 font-semibold text-marca transition hover:bg-livestream-600">+ Novo perfil</Link>}
      />
      <AbasAcesso ativa="perfis" usuarios={pode(eu.acessos, "usuarios:gerenciar")} perfis />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {perfis.map((p) => {
          const gerais = p.chaves.filter((k) => !k.includes("|"));
          const areas = AREAS.map((a) => ({ nome: a.nome, n: a.itens.filter((i) => gerais.includes(i.id)).length, t: a.itens.length })).filter((a) => a.n > 0);
          const estudios = p.chaves.some((k) => k.startsWith("*|")) ? "todos os estúdios" : new Set(p.chaves.filter((k) => k.includes("|")).map((k) => k.split("|")[0])).size + " estúdio(s)";
          return (
            <Cartao key={p.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-online">{p.nome}</h2>
                  <p className="text-sm text-tinta-2">{p.descricao}</p>
                </div>
                <span className="num shrink-0 rounded-full bg-realce px-2.5 py-1 text-xs font-medium text-online">{contagem[p.id] ?? 0} usuário(s)</span>
              </div>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {areas.map((a) => <li key={a.nome} className="num rounded-md bg-fundo px-2 py-1 text-xs text-tinta-2">{a.nome} {a.n}/{a.t}</li>)}
                {!areas.length && <li className="text-xs text-tinta-3">Sem permissões</li>}
              </ul>
              <div className="mt-4 flex items-center justify-between text-xs text-tinta-3">
                <span>{gerais.length} permissões · {estudios}{p.restrito ? " · exige shoppings/marcas" : ""}</span>
                <Link href={`/usuarios/perfis/${encodeURIComponent(p.id)}`} className="text-sm font-medium text-online hover:underline">Editar</Link>
              </div>
            </Cartao>
          );
        })}
      </div>
    </>
  );
}
