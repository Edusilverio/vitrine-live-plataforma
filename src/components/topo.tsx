import Image from "next/image";
import Link from "next/link";
import { sair } from "@/app/login/acoes";
import type { Usuario } from "@/lib/auth/usuarios";
import { IconeSair } from "./icones";
import { BotaoMenu } from "./botao-menu";
import { BotaoTema } from "./botao-tema";
import { Sino } from "./sino";

function iniciais(nome: string) {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

export function Topo({ usuario, comMenu = false }: { usuario: Usuario; comMenu?: boolean }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-borda bg-superficie/95 px-4 backdrop-blur sm:px-5">
      <div className="flex items-center gap-3 sm:gap-4">
        {comMenu && <BotaoMenu />}
        <Link href="/" aria-label="Início">
          <Image src="/brand/logo-vitrine.svg" alt="Vitrine Live" width={1095} height={343} priority className="h-auto w-[132px] dark:hidden" />
          <Image src="/brand/logo-vitrine-escuro.svg" alt="Vitrine Live" width={1095} height={343} priority className="h-auto w-[132px] hidden dark:block" />
        </Link>
        <span className="hidden h-6 w-px bg-borda sm:block" />
        <span className="hidden text-xs font-medium tracking-[0.2em] text-online-600 sm:block">LIVE COMMERCE</span>
      </div>
      <div className="flex items-center gap-1 sm:gap-3">
        <BotaoTema />
        <Sino />
        <Link href="/conta" title="Minha conta" className="flex items-center gap-3 rounded-lg py-1 pr-2 pl-1 transition hover:bg-fundo">
        <div className="flex size-9 items-center justify-center rounded-full bg-marca text-sm font-semibold text-livestream">
          {iniciais(usuario.nome)}
        </div>
        <div className="hidden leading-tight sm:block">
          <div className="text-sm font-medium text-tinta">{usuario.nome}</div>
          <div className="text-[11px] tracking-wider text-tinta-3 uppercase">{usuario.perfilNome}</div>
        </div>
        </Link>
        <form action={sair}>
          <button type="submit" title="Sair" className="ml-1 rounded-lg p-2 text-tinta-2 transition hover:bg-fundo hover:text-online">
            <IconeSair />
            <span className="sr-only">Sair</span>
          </button>
        </form>
      </div>
    </header>
  );
}
