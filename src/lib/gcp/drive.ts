import "server-only";

const FORMATOS = {
  sheets: { google: "application/vnd.google-apps.spreadsheet", office: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", link: "spreadsheets" },
  slides: { google: "application/vnd.google-apps.presentation", office: "application/vnd.openxmlformats-officedocument.presentationml.presentation", link: "presentation" },
} as const;

/** Sobe um .xlsx ou .pptx para o Drive do usuário já convertido para Google Planilhas ou Apresentações. */
export async function criarNoDrive(accessToken: string, nome: string, arquivo: Buffer, formato: keyof typeof FORMATOS): Promise<string> {
  const f = FORMATOS[formato];
  const limite = "vl" + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name: nome, mimeType: f.google });
  const corpo = Buffer.concat([
    Buffer.from(`--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${limite}\r\nContent-Type: ${f.office}\r\n\r\n`),
    arquivo,
    Buffer.from(`\r\n--${limite}--`),
  ]);
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": `multipart/related; boundary=${limite}` },
    body: corpo,
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) throw new Error(`drive ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = (await r.json()) as { id: string; webViewLink?: string };
  return j.webViewLink ?? `https://docs.google.com/${f.link}/d/${j.id}/edit`;
}
