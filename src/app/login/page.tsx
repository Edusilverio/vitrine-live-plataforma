import type { Metadata } from "next";
import Image from "next/image";
import { FormularioLogin } from "./formulario";
import { googleAtivo } from "@/lib/auth/google";
import { DEMO } from "@/lib/demo/modo";

// Acessos criados por scripts/gerar-demo.mjs (todos com a senha demo1234).
const ACESSOS_DEMO: [string, string][] = [
  ["admin@vitrinelive.demo", "Administrador: vê e altera tudo"],
  ["operacoes@vitrinelive.demo", "Operações: agenda, estúdios e pós-live"],
  ["comercial@vitrinelive.demo", "Comercial: dashboards e solicitações"],
  ["estudio@vitrinelive.demo", "Equipe de estúdio: pós-live dos seus estúdios"],
  ["cliente@vitrinelive.demo", "Cliente: só os dados da própria marca"],
];

const ERROS: Record<string, string> = {
  google_off: "O login com Google ainda não está configurado.",
  google_cancelado: "Login com Google cancelado.",
  google_expirou: "A tentativa de login expirou. Tente de novo.",
  google_dominio: "Use a sua conta Google da Vitrine Live (@vitrinelive.demo).",
  google_sem_cadastro: "ainda não tem acesso à plataforma. Peça a um administrador para cadastrar o seu e-mail.",
  google_ferias: "Seu acesso está em modo férias. Ele volta automaticamente no dia do retorno.",
  google_falhou: "Não foi possível entrar com o Google agora. Tente de novo.",
};

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaLogin({ searchParams }: { searchParams: Promise<{ voltar?: string; erro?: string; email?: string; ate?: string }> }) {
  const { voltar, erro, email, ate } = await searchParams;
  let msgErro = erro ? ERROS[erro] : undefined;
  if (erro === "google_sem_cadastro") msgErro = `A conta ${email ?? ""} ${ERROS[erro]}`;
  if (erro === "google_ferias" && ate && /^d{4}-d{2}-d{2}$/.test(ate)) {
    const [a, m, d] = ate.split("-");
    msgErro = `Seu acesso está em modo férias até ${d}/${m}/${a}. Ele volta automaticamente nesse dia.`;
  }
  const comGoogle = googleAtivo();
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_520px]">
      <section className="relative hidden overflow-hidden bg-marca lg:flex lg:flex-col lg:justify-between lg:p-14">
        <div className="text-sm font-medium tracking-[0.2em] text-livestream">PLATAFORMA INTERNA</div>
        <div>
          <h1 className="max-w-xl text-5xl leading-tight font-semibold text-white">
            Hora da live.
            <br />
            <span className="text-livestream">Dados de todas as lojas</span> num lugar só.
          </h1>
          <p className="mt-6 max-w-md text-lg text-baby/80">
            GMV, audiência e conversão das lives da Vitrine Live, em todas as plataformas, atualizados todos os dias.
          </p>
        </div>
        <div className="text-sm text-baby/60">Vitrine Live · projeto de demonstração</div>
        <div aria-hidden className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full border-[40px] border-livestream/10" />
      </section>

      <section className="flex items-center justify-center bg-superficie px-6 py-12">
        <div className="w-full max-w-sm">
          <Image src="/brand/logo-vitrine.svg" alt="Vitrine Live" width={1095} height={343} priority className="mb-10 h-auto w-52 -ml-4 dark:hidden" />
          <Image src="/brand/logo-vitrine-escuro.svg" alt="Vitrine Live" width={1095} height={343} priority className="mb-10 h-auto w-52 -ml-4 hidden dark:block" />
          <h2 className="text-2xl font-semibold text-online">Entrar</h2>
          <p className="mt-1 mb-8 text-sm text-tinta-2">Use seu e-mail da Vitrine Live.</p>
          {msgErro && (
            <p role="alert" className="mb-5 flex items-start gap-2 rounded-lg bg-critico/8 px-3 py-2 text-sm text-critico">
              <span aria-hidden>⚠</span> {msgErro}
            </p>
          )}
          {comGoogle && (
            <>
              <a
                href={`/login/google?voltar=${encodeURIComponent(voltar ?? "/")}`}
                className="flex w-full items-center justify-center gap-3 rounded-lg border border-borda bg-superficie px-4 py-2.5 font-medium text-tinta transition hover:bg-fundo"
              >
                <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                  <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                </svg>
                Entrar com o Google
              </a>
              <div className="my-6 flex items-center gap-3 text-xs text-tinta-3">
                <span className="h-px flex-1 bg-borda" /> ou com e-mail e senha <span className="h-px flex-1 bg-borda" />
              </div>
            </>
          )}
          <FormularioLogin voltar={voltar ?? "/"} />
          {DEMO && (
            <div className="mt-8 rounded-xl border border-borda bg-fundo p-4 text-sm">
              <p className="font-medium text-tinta">Demonstração com dados fictícios</p>
              <p className="mt-1 text-tinta-2">Senha de todos os acessos: <code className="rounded bg-superficie px-1.5 py-0.5 text-tinta">demo1234</code></p>
              <ul className="mt-3 space-y-1.5">
                {ACESSOS_DEMO.map(([email, papel]) => (
                  <li key={email}>
                    <code className="text-online">{email}</code>
                    <span className="block text-xs text-tinta-3">{papel}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
