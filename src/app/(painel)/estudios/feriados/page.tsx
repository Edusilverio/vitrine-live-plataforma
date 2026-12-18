import { CabecalhoPagina, Cartao } from "@/components/ui";
import { listarFeriados } from "@/lib/dados/estudios";
import { hojeSP } from "@/lib/periodo";
import { acaoExcluirFeriado } from "../acoes";
import { AbasOperacao, acessoOperacao } from "../comum";
import { FormFeriado } from "./form";

export const metadata = { title: "Feriados · Vitrine Live" };

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const fmt = (d: string) => `${d.split("-").reverse().join("/")} (${SEMANA[new Date(d + "T12:00:00Z").getUTCDay()]})`;

export default async function PaginaFeriados() {
  const { pode } = await acessoOperacao();
  const feriados = await listarFeriados();
  const hoje = hojeSP();
  const proximos = feriados.filter((f) => f.data >= hoje), passados = feriados.filter((f) => f.data < hoje).reverse();
  const lista = (itens: typeof feriados) => (
    <ul className="divide-y divide-grade">
      {itens.map((f) => (
        <li key={f.data} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span><span className="num font-medium text-tinta">{fmt(f.data)}</span> · <span className="text-tinta-2">{f.descricao}</span></span>
          {pode.horarios && (
            <form action={acaoExcluirFeriado}>
              <input type="hidden" name="data" value={f.data} />
              <button type="submit" className="rounded-lg px-2 py-1 text-sm text-critico hover:bg-critico/5">Remover</button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <CabecalhoPagina exportar={false} titulo="Estúdios e equipe" subtitulo="Feriados valem para todos os estúdios. Para um estúdio só, use as exceções dele." />
      <AbasOperacao ativa="feriados" />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          {pode.horarios && <Cartao titulo="Adicionar feriado"><FormFeriado /></Cartao>}
          <Cartao titulo={`Próximos · ${proximos.length}`}>{proximos.length ? lista(proximos) : <p className="text-sm text-tinta-3">Nenhum feriado cadastrado daqui para frente.</p>}</Cartao>
        </div>
        <Cartao titulo={`Anteriores · ${passados.length}`}>{passados.length ? lista(passados) : <p className="text-sm text-tinta-3">Nenhum.</p>}</Cartao>
      </div>
    </>
  );
}
