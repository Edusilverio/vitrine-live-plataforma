import { Suspense } from "react";
import { BarraLateral } from "@/components/barra-lateral";
import { Topo } from "@/components/topo";
import { exigirPermissao } from "@/lib/auth/sessao";
import { pode } from "@/lib/auth/papeis";
import { ProvedorPermissoes } from "@/components/permissoes-tela";
import { AssistenteIA } from "@/components/ia/assistente";
import { podeUsarIA } from "@/lib/ia/acesso";

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const usuario = await exigirPermissao("macro:ver");
  return (
    <>
      <Topo usuario={usuario} comMenu />
      <div className="flex min-h-[calc(100vh-4rem)]">
        <Suspense fallback={<div className="hidden w-64 md:block" />}>
          <BarraLateral podeGerenciar={pode(usuario.acessos, "usuarios:gerenciar") || pode(usuario.acessos, "perfis:gerenciar")} podeContas={pode(usuario.acessos, "contas:editar")} verLojas={usuario.verLojas && usuario.verValores} verKpis={pode(usuario.acessos, "kpis:ver")}
            verEstudios={["estudios:ver", "estudios:configurar", "horarios:configurar", "marca:cadastrar"].some((k) => pode(usuario.acessos, k))} verAgenda={pode(usuario.acessos, "agenda:ver")}
            verSolicitacoes={["solicitacao:live", "solicitacao:alteracao", "solicitacao:cancelamento", "solicitacao:aprovar"].some((k) => pode(usuario.acessos, k))}
            verPosLive={["feedback:ver", "feedback:preencher", "feedback:editar"].some((k) => pode(usuario.acessos, k))}
            verPainel={pode(usuario.acessos, "agenda:painel")} verAlertas={pode(usuario.acessos, "alertas:ver")} verPerformance={pode(usuario.acessos, "usuarios:gerenciar")} />
        </Suspense>
        <main className="min-w-0 flex-1 px-5 py-7 lg:px-9">
          <ProvedorPermissoes valor={{ exportar: pode(usuario.acessos, "dados:exportar") }}>{children}</ProvedorPermissoes>
        </main>
      </div>
      {podeUsarIA(usuario) && <AssistenteIA />}
    </>
  );
}
