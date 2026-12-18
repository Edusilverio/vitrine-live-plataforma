import Link from "next/link";
import { CabecalhoPagina, Cartao, CartaoKpi } from "@/components/ui";
import { pode } from "@/lib/auth/papeis";
import { conciliar, NOME_ESTADO, pistasDeConta, type Conciliada, type Estado } from "@/lib/dados/conciliacao";
import { hojeSP, somarDias } from "@/lib/dados/agenda";
import { listarEstudios } from "@/lib/dados/estudios";
import { fmt } from "@/lib/formato";
import { acessoAgenda } from "../comum";
import { br, COR_ESTADO, diaCurto } from "../visual";

export const metadata = { title: "Agenda × TikTok · Vitrine Live" };

const mesNome = (m: string) => new Date(m + "-15T12:00:00Z").toLocaleDateString("pt-BR", { timeZone: "UTC", month: "long", year: "numeric" });
const somarMes = (m: string, n: number) => { const d = new Date(m + "-15T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const dur = (s: number) => `${Math.floor(s / 3600)}h${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`;

export default async function PaginaAgendaTikTok({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const acesso = await acessoAgenda();
  const sp = await searchParams;
  const hoje = hojeSP();
  const mes = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : hoje.slice(0, 7);
  const de = `${mes}-01`, ate = somarDias(`${somarMes(mes, 1)}-01`, -1);
  const [{ linhas, foraDaAgenda, ultima, marcas, contas }, estudios] = await Promise.all([conciliar(de, ate), listarEstudios()]);
  const pistas = await pistasDeConta(linhas, de, ate);
  const valores = acesso.u.verValores;
  const podeMarca = pode(acesso.u.acessos, "marca:cadastrar");
  const nomeEst = (id: string) => estudios.find((e) => e.id === id)?.nome ?? "—";
  const nomeMarca = (c: Conciliada) => c.marca?.nome || c.item.descricao || "Sem marca";

  const passadas = linhas.filter((c) => c.estado !== "aguardando");
  const conta = (e: Estado) => linhas.filter((c) => c.estado === e).length;
  const ligadas = conta("ligada");
  const gmv = linhas.reduce((s, c) => s + c.lives.reduce((t, l) => t + l.gmv, 0), 0);
  const comConta = passadas.filter((c) => c.estado !== "sem_conta" && c.estado !== "confirmada_sem_live").length;

  // Por marca
  const porMarca = new Map<string, Conciliada[]>();
  for (const c of linhas) porMarca.set(c.item.marcaId || c.item.descricao, [...(porMarca.get(c.item.marcaId || c.item.descricao) ?? []), c]);
  const marcasLinhas = [...porMarca].map(([k, cs]) => ({ k, cs, marca: cs[0].marca, ligadas: cs.filter((c) => c.estado === "ligada").length, gmv: cs.reduce((s, c) => s + c.lives.reduce((t, l) => t + l.gmv, 0), 0) }))
    .sort((a, b) => b.cs.length - a.cs.length);
  const nomeConta = new Map(foraDaAgenda.map((l) => [l.creator, l.nome]));
  const foraPorMarca = (marcaId: string) => { const cs = new Set(contas.get(marcaId) ?? []); return foraDaAgenda.filter((l) => cs.has(l.creator)).length; };

  return (
    <>
      <div>
        <Link href={`/agenda?v=lista&d=${de}`} className="text-sm text-tinta-2 hover:text-online">← Agenda</Link>
        <CabecalhoPagina exportar={false} titulo="Agenda × TikTok" subtitulo={`Lives operadas pela agência ligadas às lives do TikTok · ${mesNome(mes)}${ultima ? ` · dados do TikTok até ${br(ultima)}` : ""}`}
          direita={<div className="flex items-center gap-1.5">
            <Link href={`?m=${somarMes(mes, -1)}`} aria-label="Mês anterior" className="flex size-9 items-center justify-center rounded-lg border border-borda bg-superficie text-tinta-2 hover:bg-fundo">‹</Link>
            <span className="min-w-36 text-center text-sm font-medium text-tinta first-letter:uppercase">{mesNome(mes)}</span>
            <Link href={`?m=${somarMes(mes, 1)}`} aria-label="Próximo mês" className="flex size-9 items-center justify-center rounded-lg border border-borda bg-superficie text-tinta-2 hover:bg-fundo">›</Link>
          </div>} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoKpi destaque rotulo="Lives operadas ligadas ao TikTok" valor={ligadas} formato="int"
          rodape={<span className="num">de {comConta} com conta da marca ligada{comConta ? ` (${fmt(ligadas / comConta, "pct")})` : ""}</span>} />
        {valores && <CartaoKpi rotulo="GMV das lives operadas" valor={gmv} formato="brl" ajuda="GMV atribuído das lives do TikTok ligadas às lives da agenda" />}
        <CartaoKpi rotulo="Sem live no TikTok" valor={conta("sem_live") + conta("confirmada_sem_live")} formato="int" ajuda="A marca tem conta ligada, mas nenhuma live dessa conta no horário" />
        <CartaoKpi rotulo="Marca sem conta ligada" valor={conta("sem_conta")} formato="int" ajuda="Ligue a marca a um grupo do Cadastro de contas (Estúdios e equipe › Marcas)" />
      </div>

      <Cartao className="mt-5" titulo="Por marca" subtitulo="A ligação usa o grupo do Cadastro de contas escolhido no cadastro da marca.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-borda text-left text-xs text-tinta-3"><tr>
              {["Marca", "Contas do TikTok", "Na agenda", "Ligadas", ...(valores ? ["GMV ligado"] : []), "Fora da agenda"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 font-medium">{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-grade">
              {marcasLinhas.map(({ k, cs, marca, ligadas: lig, gmv: g }) => {
                const cts = cs[0].contas, pista = marca ? pistas.get(marca.id) : undefined;
                return (
                  <tr key={k}>
                    <td className="px-3 py-2.5 font-medium text-tinta">{marca && podeMarca ? <Link href={`/estudios/marcas/${marca.id}`} className="text-online hover:underline">{marca.nome}</Link> : nomeMarca(cs[0])}</td>
                    <td className="px-3 py-2.5 text-tinta-2">
                      {cts.length ? cts.map((c) => `@${c}`).join(", ") : <span className="text-tinta-3">sem conta ligada</span>}
                      {!cts.length && pista?.length ? <span className="block text-xs text-tinta-3">Provável: {pista.map((p) => `@${p.conta} (live no mesmo horário em ${p.vezes} de ${p.de})`).join("; ")}</span> : null}
                    </td>
                    <td className="num px-3 py-2.5">{cs.length}</td>
                    <td className="num px-3 py-2.5">{cts.length ? `${lig}` : "—"}</td>
                    {valores && <td className="num px-3 py-2.5">{lig ? fmt(g, "brl") : "—"}</td>}
                    <td className="num px-3 py-2.5 text-tinta-2">{marca && cts.length ? foraPorMarca(marca.id) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Cartao>

      <Cartao className="mt-5" titulo="Lives da agenda" subtitulo="Clique numa live para conferir ou trocar a ligação.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="border-b border-borda text-left text-xs text-tinta-3"><tr>
              {["Data", "Agenda", "Marca", "Estúdio", "Situação", "Live no TikTok", ...(valores ? ["GMV"] : [])].map((h) => <th key={h} scope="col" className="px-3 py-2.5 font-medium">{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-grade">
              {linhas.map((c) => (
                <tr key={c.item.id} className="hover:bg-fundo">
                  <td className="num px-3 py-2.5 whitespace-nowrap text-tinta-2">{diaCurto(c.item.data)} {br(c.item.data).slice(0, 5)}</td>
                  <td className="num px-3 py-2.5 whitespace-nowrap">{c.item.inicio}–{c.item.fim}</td>
                  <td className="px-3 py-2.5"><Link href={`/agenda/${c.item.id}`} className="font-medium text-online hover:underline">{nomeMarca(c)}</Link></td>
                  <td className="px-3 py-2.5 text-tinta-2">{nomeEst(c.item.estudioId)}</td>
                  <td className="px-3 py-2.5"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${COR_ESTADO[c.estado]}`}>{NOME_ESTADO[c.estado]}{c.manual ? " · à mão" : ""}</span></td>
                  <td className="px-3 py-2.5 text-tinta-2">{c.lives.map((l) => <span key={l.room_id} className="num block whitespace-nowrap">@{l.creator} · {l.data !== c.item.data ? `${br(l.data).slice(0, 5)} ` : ""}{l.inicio} · {dur(l.duracao_s)}</span>)}{!c.lives.length && "—"}</td>
                  {valores && <td className="num px-3 py-2.5 whitespace-nowrap">{c.lives.length ? fmt(c.lives.reduce((s, l) => s + l.gmv, 0), "brl") : "—"}</td>}
                </tr>
              ))}
              {!linhas.length && <tr><td colSpan={7} className="px-3 py-6 text-tinta-2">Nenhuma live na agenda em {mesNome(mes)}.</td></tr>}
            </tbody>
          </table>
        </div>
      </Cartao>

      <Cartao className="mt-5" titulo="Lives das marcas fora da agenda" subtitulo="Lives do TikTok das contas ligadas às marcas que não batem com nenhuma live da agenda: podem ser lives da própria marca, sem a agência, ou lives que faltam na agenda.">
        {foraDaAgenda.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-borda text-left text-xs text-tinta-3"><tr>
                {["Data", "Início", "Conta", "Duração", ...(valores ? ["GMV"] : [])].map((h) => <th key={h} scope="col" className="px-3 py-2.5 font-medium">{h}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-grade">
                {foraDaAgenda.map((l) => (
                  <tr key={l.room_id}>
                    <td className="num px-3 py-2 text-tinta-2">{diaCurto(l.data)} {br(l.data).slice(0, 5)}</td>
                    <td className="num px-3 py-2">{l.inicio}</td>
                    <td className="px-3 py-2">{nomeConta.get(l.creator)} <span className="text-tinta-3">@{l.creator}</span></td>
                    <td className="num px-3 py-2">{dur(l.duracao_s)}</td>
                    {valores && <td className="num px-3 py-2">{fmt(l.gmv, "brl")}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-tinta-2">Nenhuma.</p>}
      </Cartao>
      <p className="mt-4 text-xs text-tinta-3">{marcas.filter((m) => m.grupo).length} de {marcas.length} marcas ligadas a um grupo do Cadastro de contas.</p>
    </>
  );
}
