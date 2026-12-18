import Link from "next/link";
import { redirect } from "next/navigation";
import { Topo } from "@/components/topo";
import { usuarioAtual } from "@/lib/auth/sessao";
import { FormTrocarSenha } from "./formulario";

export const metadata = { title: "Minha conta · Vitrine Live" };

export default async function PaginaConta() {
  const eu = await usuarioAtual();
  if (!eu) redirect("/login");
  const primeiro = eu.trocarSenha;

  return (
    <>
      <Topo usuario={eu} />
      <main className="mx-auto max-w-md px-5 py-10">
        {!primeiro && <Link href="/" className="text-sm text-tinta-2 hover:text-online">← Voltar ao painel</Link>}
        <h1 className="mt-2 text-[28px] leading-tight font-semibold text-online">{primeiro ? "Bem-vindo(a)!" : "Minha conta"}</h1>
        <p className="mt-1 text-tinta-2">
          {primeiro
            ? "Antes de começar, crie a sua senha. Ela substitui a senha provisória que você recebeu."
            : `${eu.email} · ${eu.perfilNome}`}
        </p>
        <section className="mt-6 rounded-2xl border border-borda bg-superficie p-6">
          {eu.doAmbiente ? (
            <p className="text-sm text-tinta-2">
              Este é o acesso principal, definido no servidor. Para trocar a senha, gere um hash novo com
              <code className="mx-1 rounded bg-fundo px-1.5 py-0.5">npm run senha</code> e atualize o segredo
              <code className="mx-1 rounded bg-fundo px-1.5 py-0.5">vl-admin-senha-hash</code> no Secret Manager.
            </p>
          ) : (
            <FormTrocarSenha primeiro={primeiro} />
          )}
        </section>
      </main>
    </>
  );
}
