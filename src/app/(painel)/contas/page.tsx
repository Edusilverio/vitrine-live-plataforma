import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { agrupar, listarContas } from "@/lib/dados/contas";
import { Aviso, CabecalhoPagina, Cartao } from "@/components/ui";
import { acaoConfirmarSugestoes } from "./acoes";
import { TabelaContas } from "./tabela";

export const metadata: Metadata = { title: "Cadastro de contas" };

export default async function PaginaContas() {
  await exigirPermissao("contas:editar");
  const contas = await listarContas();
  const grupos = agrupar(contas);
  const shoppings = grupos.filter((g) => g.segmento === "shopping");
  const marcas = grupos.filter((g) => g.segmento === "marca");
  const sugestoes = contas.filter((c) => c.sugerido && c.segmento).length;
  const aConferir = contas.filter((c) => !c.segmento).length;

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <CabecalhoPagina
        titulo="Cadastro de contas"
        subtitulo="Segmento e grupo de cada conta: alimentam o filtro das páginas e o acesso dos usuários por shopping ou marca."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Cartao><p className="text-sm text-tinta-2">Shoppings</p><p className="num mt-1 text-2xl font-semibold text-online">{shoppings.length}</p><p className="mt-1 text-xs text-tinta-3">{shoppings.map((s) => `${s.nome} (${s.contas.length})`).join(" · ")}</p></Cartao>
        <Cartao><p className="text-sm text-tinta-2">Marcas</p><p className="num mt-1 text-2xl font-semibold text-online">{marcas.length}</p><p className="mt-1 text-xs text-tinta-3">Contas de marca, sem shopping</p></Cartao>
        <Cartao><p className="text-sm text-tinta-2">Pendências</p><p className="num mt-1 text-2xl font-semibold text-online">{aConferir} a conferir</p><p className="mt-1 text-xs text-tinta-3">{sugestoes} sugestões automáticas ainda não confirmadas</p></Cartao>
      </div>
      {sugestoes > 0 && (
        <Aviso>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>As sugestões vêm do nome da conta (ex.: “Horizonte”, “Atlântico”) e já valem no filtro. Confirme para fixar; contas novas aparecem aqui como sugestão.</span>
            <form action={acaoConfirmarSugestoes}>
              <button type="submit" className="rounded-lg bg-livestream px-3 py-1.5 text-sm font-semibold text-marca hover:bg-livestream-600">Confirmar todas as sugestões</button>
            </form>
          </div>
        </Aviso>
      )}
      <Cartao>
        <TabelaContas contas={contas} shoppings={shoppings.map((s) => s.nome)} marcas={marcas.map((s) => s.nome)} />
      </Cartao>
    </div>
  );
}
