import "server-only";
import { GoogleAuth } from "google-auth-library";

// Gemini pelo Vertex AI, com a identidade do próprio servidor (conta de serviço do Cloud Run; ADC no computador).
// Sem chave: quem paga é o projeto. Endpoint global (os modelos novos só existem lá).

const PROJETO = process.env.IA_PROJETO || process.env.BQ_PROJETO || "seu-projeto";
const LOCAL = process.env.IA_LOCAL || "global";
const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] });

/** Modelos que o painel oferece (o primeiro é o padrão). Configurável por IA_MODELOS="a,b,c". */
export const MODELOS = (process.env.IA_MODELOS || "gemini-3.8-flash,gemini-4-argon,gemini-4-carbon,gemini-4-neon,gemini-4-hydrogen")
  .split(",").map((s) => s.trim()).filter(Boolean);

export type Parte =
  | { text: string; thought?: boolean; thoughtSignature?: string }
  | { functionCall: { name: string; args: Record<string, unknown> }; thoughtSignature?: string }
  | { functionResponse: { name: string; response: Record<string, unknown> } }
  | { inlineData: { mimeType: string; data: string } };
export type Mensagem = { role: "user" | "model"; parts: Parte[] };
export type Ferramenta = { name: string; description: string; parameters: Record<string, unknown> };
export type Uso = { entrada: number; saida: number };

export class ErroIA extends Error {
  status: number;
  constructor(status: number, msg: string) { super(msg); this.status = status; }
}

/** Uma chamada ao modelo. `semFerramentas` força a resposta final em texto. */
export async function gerar(modelo: string, p: { sistema: string; conversa: Mensagem[]; ferramentas?: Ferramenta[]; semFerramentas?: boolean; pensar?: "low" | "high" }): Promise<{ partes: Parte[]; uso: Uso; fim: string }> {
  if (!MODELOS.includes(modelo)) throw new ErroIA(400, `Modelo não permitido: ${modelo}`);
  const host = LOCAL === "global" ? "aiplatform.googleapis.com" : `${LOCAL}-aiplatform.googleapis.com`;
  const url = `https://${host}/v1/projects/${PROJETO}/locations/${LOCAL}/publishers/google/models/${modelo}:generateContent`;
  const corpo: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: p.sistema }] },
    contents: p.conversa,
    generationConfig: { maxOutputTokens: 32_768, ...(p.pensar ? { thinkingConfig: { thinkingLevel: p.pensar.toUpperCase() } } : {}) },
  };
  if (p.ferramentas?.length) {
    corpo.tools = [{ functionDeclarations: p.ferramentas }];
    corpo.toolConfig = { functionCallingConfig: { mode: p.semFerramentas ? "NONE" : "AUTO" } };
  }
  const cli = await auth.getClient();
  const tok = (await cli.getAccessToken()).token;
  let ultimo: unknown = null;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const j = (await r.json().catch(() => ({}))) as {
      candidates?: { content?: { parts?: Parte[] }; finishReason?: string }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
      error?: { message?: string };
    };
    if (r.ok) {
      const c = j.candidates?.[0];
      const u = j.usageMetadata ?? {};
      return {
        partes: c?.content?.parts ?? [],
        fim: c?.finishReason ?? "",
        // Pensamento é cobrado como saída.
        uso: { entrada: u.promptTokenCount ?? 0, saida: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) },
      };
    }
    ultimo = j.error?.message ?? r.statusText;
    // Modelo que não aceita o nível de raciocínio: tenta de novo sem ele.
    if (r.status === 400 && /thinking/i.test(String(ultimo)) && "thinkingConfig" in (corpo.generationConfig as object)) {
      corpo.generationConfig = { maxOutputTokens: 32_768 };
      continue;
    }
    if (r.status !== 429 && r.status < 500) throw new ErroIA(r.status, String(ultimo));
    await new Promise((ok) => setTimeout(ok, 2000 * (tentativa + 1)));
  }
  throw new ErroIA(503, `O Gemini não respondeu: ${ultimo}`);
}
