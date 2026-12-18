import Link from "next/link";

export const metadata = { title: "Exportação" };

const MOTIVOS: Record<string, string> = {
  cancelado: "A autorização do Google foi cancelada. Para abrir no Google, aceite a permissão de criar arquivos no seu Drive.",
  sem_permissao: "Sem a permissão de criar arquivos no Drive não dá para abrir no Google. Tente de novo e marque a permissão.",
  expirou: "A exportação expirou (vale por 15 minutos). Volte à página e clique no botão do Google de novo.",
  sessao: "Sua sessão na plataforma expirou. Entre de novo e repita a exportação.",
  falhou: "O Google não aceitou o arquivo agora. Tente de novo ou baixe o arquivo (Excel ou PowerPoint).",
};

export default async function PaginaErroExportar({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  const { motivo } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md rounded-2xl border border-borda bg-superficie p-8 text-center">
        <h1 className="text-xl font-semibold text-online">Não foi possível abrir no Google</h1>
        <p className="mt-3 text-tinta-2">{MOTIVOS[motivo ?? ""] ?? MOTIVOS.falhou}</p>
        <Link href="/" className="mt-6 inline-block rounded-lg bg-livestream px-4 py-2 font-semibold text-marca hover:bg-livestream-600">Voltar à plataforma</Link>
      </div>
    </main>
  );
}
