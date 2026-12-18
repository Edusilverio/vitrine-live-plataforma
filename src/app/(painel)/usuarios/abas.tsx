import Link from "next/link";

/** Abas da página Usuários e acessos. */
export function AbasAcesso({ ativa, usuarios, perfis }: { ativa: "usuarios" | "perfis"; usuarios: boolean; perfis: boolean }) {
  const abas = [
    usuarios && { id: "usuarios", href: "/usuarios", rotulo: "Usuários" },
    perfis && { id: "perfis", href: "/usuarios/perfis", rotulo: "Perfis de acesso" },
  ].filter(Boolean) as { id: string; href: string; rotulo: string }[];
  return (
    <nav aria-label="Seções de acesso" className="mb-5 flex gap-1 border-b border-borda">
      {abas.map((a) => (
        <Link key={a.id} href={a.href} aria-current={a.id === ativa ? "page" : undefined}
          className={"-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition " + (a.id === ativa ? "border-online text-online" : "border-transparent text-tinta-2 hover:text-tinta")}>
          {a.rotulo}
        </Link>
      ))}
    </nav>
  );
}
