import Link from "next/link";

export default function SemAcesso() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-2xl font-semibold text-online">Sem acesso a esta página</h1>
      <p className="text-tinta-2">Seu perfil não tem permissão para ver este conteúdo.</p>
      <Link href="/" className="mt-2 rounded-lg bg-livestream px-4 py-2 font-semibold text-marca">Voltar ao início</Link>
    </main>
  );
}
