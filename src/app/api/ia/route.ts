import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/auth/sessao";
import { hojeSP } from "@/lib/periodo";
import { compactar, executar, montarPedido, type Evento } from "@/lib/ia/agente";
import { PRESETS } from "@/lib/ia/presets";
import { consumo, excluirRelatorio, lerLimites, meusRelatorios, obterRelatorio, podeComecar, registrar, salvarRelatorio } from "@/lib/ia/uso";
import { ErroIA, MODELOS, type Mensagem, type Parte } from "@/lib/ia/vertex";
import { podeUsarIA } from "@/lib/ia/acesso";
import { xlsxParaTexto } from "@/lib/xlsx-ler";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

const DIA = /^\d{4}-\d{2}-\d{2}$/;

// Anexos: PDF e imagem vão como arquivo para o Gemini; texto (txt, csv, md, json, e-mail .eml) vai como texto;
// planilha .xlsx é lida aqui e vai como texto (uma tabela por aba).
const BINARIOS = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const ANEXOS_MAX = 5, ANEXOS_MB = 8;
function lerAnexos(v: unknown): Parte[] | string {
  if (!Array.isArray(v) || !v.length) return [];
  if (v.length > ANEXOS_MAX) return `No máximo ${ANEXOS_MAX} anexos por pedido.`;
  const partes: Parte[] = [];
  let total = 0;
  for (const a of v as { nome?: unknown; tipo?: unknown; dados?: unknown }[]) {
    const nome = String(a?.nome ?? "anexo").slice(0, 120), tipo = String(a?.tipo ?? ""), dados = String(a?.dados ?? "");
    total += (dados.length * 3) / 4;
    if (total > ANEXOS_MB * 1e6) return `Os anexos passam de ${ANEXOS_MB} MB juntos.`;
    if (/\.xlsx$/i.test(nome) || tipo === XLSX) {
      try { partes.push({ text: `Anexo: ${nome} (planilha; colunas separadas por tabulação, números sem formatação)\n${xlsxParaTexto(Buffer.from(dados, "base64"))}` }); }
      catch { return `Não consegui ler a planilha ${nome}. Confira se é um .xlsx válido (ou salve como CSV).`; }
    } else if (BINARIOS.includes(tipo)) partes.push({ text: `Anexo: ${nome}` }, { inlineData: { mimeType: tipo, data: dados } });
    else if (/^text\/|json$|rfc822$/.test(tipo) || /\.(txt|csv|md|json|eml)$/i.test(nome)) partes.push({ text: `Anexo: ${nome}\n${Buffer.from(dados, "base64").toString("utf8").slice(0, 120_000)}` });
    else return `Tipo de arquivo não aceito: ${nome}. Use PDF, imagem (PNG, JPG), planilha (XLSX ou CSV), TXT, MD ou EML (planilha .xls antiga: salve como .xlsx).`;
  }
  return partes;
}

async function quem() {
  const u = await usuarioAtual();
  return u && podeUsarIA(u) ? u : null;
}

/** GET: lista dos relatórios salvos, consumo e limites; ?id= devolve um relatório. */
export async function GET(req: Request) {
  const u = await quem();
  if (!u) return NextResponse.json({ erro: "sem acesso" }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id");
  if (id) {
    const r = await obterRelatorio(id, u.email);
    return r ? NextResponse.json({ relatorio: r.r }) : NextResponse.json({ erro: "não encontrado" }, { status: 404 });
  }
  const [lista, uso, limites] = await Promise.all([meusRelatorios(u.email), consumo(u.email), lerLimites()]);
  return NextResponse.json({ lista, uso, limites, modelos: MODELOS, hoje: hojeSP() }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(req: Request) {
  const u = await quem();
  if (!u) return NextResponse.json({ erro: "sem acesso" }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id");
  if (id) await excluirRelatorio(id, u.email);
  return NextResponse.json({ ok: true });
}

/** POST: gera (ou ajusta) um relatório. Resposta em NDJSON: uma linha por evento, a última é "fim" ou "erro". */
export async function POST(req: Request) {
  const u = await quem();
  if (!u) return NextResponse.json({ erro: "sem acesso" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { preset?: string; de?: string; ate?: string; texto?: string; id?: string; modelo?: string; anexos?: unknown };
  const preset = PRESETS.find((p) => p.id === b.preset) ?? PRESETS[0];
  const texto = String(b.texto ?? "").slice(0, 20_000);
  const anexos = lerAnexos(b.anexos);
  if (typeof anexos === "string") return NextResponse.json({ erro: anexos }, { status: 400 });
  const de = DIA.test(b.de ?? "") ? b.de! : "", ate = DIA.test(b.ate ?? "") ? b.ate! : "";
  const modelo = MODELOS.includes(b.modelo ?? "") ? b.modelo! : MODELOS[0];
  if (!b.id && (!de || !ate || de > ate)) return NextResponse.json({ erro: "Período inválido." }, { status: 400 });
  if ((preset.id === "livre" || preset.id === "projeto") && !b.id && !texto.trim() && !anexos.length) return NextResponse.json({ erro: "Escreva o que o relatório deve trazer." }, { status: 400 });
  if (b.id && !texto.trim() && !anexos.length) return NextResponse.json({ erro: "Escreva o ajuste que você quer." }, { status: 400 });

  const limites = await lerLimites();
  const bloqueio = await podeComecar(u.email, limites);
  if (bloqueio) return NextResponse.json({ erro: bloqueio, limite: true }, { status: 429 });

  const anterior = b.id ? await obterRelatorio(b.id, u.email) : null;
  if (b.id && !anterior) return NextResponse.json({ erro: "Relatório não encontrado." }, { status: 404 });
  let conversa: Mensagem[] = [];
  try { conversa = anterior?.conversa ? (JSON.parse(anterior.conversa) as Mensagem[]) : []; } catch { conversa = []; }
  const refinar = !!anterior;
  if (refinar && !conversa.length) conversa.push({ role: "user", parts: [{ text: `Relatório anterior:\n${anterior!.r.conteudo}` }] }, { role: "model", parts: [{ text: "Certo." }] });
  conversa.push({ role: "user", parts: [{ text: montarPedido({ preset: anterior?.r.preset ?? preset.id, de, ate, texto: texto || "Veja os anexos.", refinar }) }, ...anexos] });
  const nivel = PRESETS.find((p) => p.id === (anterior?.r.preset ?? preset.id))?.nivel ?? "basico";
  const maxConsultas = nivel === "avancado" || refinar ? limites.consultasAvancado : limites.consultasBasico;

  const enc = new TextEncoder();
  const corpo = new ReadableStream({
    async start(ctrl) {
      const enviar = (e: Evento | Record<string, unknown>) => ctrl.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      const gasto = { entrada: 0, saida: 0, bytes: 0 };
      let registrado = false;
      const contar = async () => { if (registrado) return 0; registrado = true; return registrar(u.email, limites, gasto.entrada, gasto.saida, gasto.bytes).catch(() => 0); };
      try {
        const r = await executar(modelo, conversa, limites, maxConsultas, 420_000, enviar, gasto, nivel === "avancado" ? "high" : "low", { de, ate });
        const custo = await contar();
        if (!r.texto) throw new Error("O modelo não devolveu o relatório. Tente de novo.");
        const titulo = (r.texto.match(/^#\s+(.+)$/m)?.[1] ?? preset.nome).replace(/[*_`]/g, "").slice(0, 120);
        const id = await salvarRelatorio(anterior?.r.id ?? null, {
          dono: u.email, titulo, preset: anterior?.r.preset ?? preset.id, periodo: anterior?.r.periodo && !de ? anterior.r.periodo : `${de}|${ate}`, modelo,
          conteudo: r.texto, pedidos: [...(anterior?.r.pedidos ?? []), (texto || preset.nome).slice(0, 2000)], consultas: [...(anterior?.r.consultas ?? []), ...r.sqls],
          custoUSD: (anterior?.r.custoUSD ?? 0) + custo, avisos: r.avisos, revisao: r.revisao,
        }, compactar(conversa));
        enviar({ t: "fim", id, titulo, conteudo: r.texto, avisos: r.avisos, revisao: r.revisao, custoUSD: custo, tokens: gasto.entrada + gasto.saida });
      } catch (e) {
        console.error("ia", e);
        await contar();
        enviar({ t: "erro", texto: e instanceof ErroIA ? `Gemini: ${e.message}` : (e as Error).message });
      } finally {
        ctrl.close();
      }
    },
  });
  return new Response(corpo, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
