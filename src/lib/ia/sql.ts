// Primeira barreira das consultas da IA: o texto do SQL. Sem dependências (dá para testar com node puro).
// As outras: dry run do BigQuery (tipo do comando e tabelas lidas) e a conta de serviço da IA, que só tem leitura.

export class ErroConsulta extends Error {}

/** Objetos que a IA pode ler num dataset liberado: as views tratadas e a base de lives. */
export const objetoPermitido = (nome: string) => nome === "macro_lives" || nome.startsWith("vw_");

const PROIBIDAS = /\b(insert|update|delete|merge|create|drop|alter|truncate|grant|revoke|call|execute|immediate|export|load|declare|set|begin|commit|rollback|external_query|ml\.|vector_search|session_user|undrop|assert|raise)\b/i;

/** Tira strings e comentários (para procurar palavras proibidas só no código de verdade). */
function soCodigo(s: string) {
  return s
    .replace(/'''[\s\S]*?'''|"""[\s\S]*?"""/g, "''")
    .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''")
    .replace(/--[^\n]*|#[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ");
}

/** Confere o texto. Devolve o SQL limpo ou lança ErroConsulta com o motivo (vai para o modelo corrigir). */
export function conferirSql(sql: string, projeto: string, datasets: string[]): string {
  const s = sql.trim().replace(/;\s*$/, "");
  if (s.length > 20_000) throw new ErroConsulta("Consulta grande demais.");
  const c = soCodigo(s);
  if (!/^\s*(with|select|\()/i.test(c)) throw new ErroConsulta("Só é permitido SELECT (ou WITH ... SELECT).");
  if (c.includes(";")) throw new ErroConsulta("Mande um comando por vez, sem ';'.");
  const p = c.match(PROIBIDAS);
  if (p) throw new ErroConsulta(`Comando não permitido: ${p[1].toUpperCase()}. Só leitura (SELECT).`);
  if (/information_schema|region-|__tables__/i.test(c)) throw new ErroConsulta("Metadados do BigQuery não são permitidos.");
  if (/`[^`]*\.[^`]*\.[^`]*\.[^`]*`/.test(c)) throw new ErroConsulta("Caminho fora do dataset não é permitido.");
  // Todo objeto citado em FROM/JOIN precisa ser <projeto>.<dataset liberado>.<objeto liberado>, com o nome completo.
  for (const m of c.matchAll(/\b(from|join)\s+(`[^`]+`|[a-z0-9_.-]+)/gi)) {
    const nome = m[2].replace(/`/g, "");
    if (/^unnest$/i.test(nome) || m[2].startsWith("(")) continue;
    const partes = nome.split(".");
    if (partes.length === 1) continue; // nome de CTE (WITH x AS ...); sem dataset padrão, tabela solta nem existe
    if (partes.length !== 3) throw new ErroConsulta(`Use o nome completo \`${projeto}.<dataset>.<view>\`: ${nome}`);
    const [proj, ds, obj] = partes;
    if (proj !== projeto || !datasets.includes(ds)) throw new ErroConsulta(`${nome} está fora do dataset liberado.`);
    if (!objetoPermitido(obj)) throw new ErroConsulta(`${obj} não está liberado: use as views vw_* ou macro_lives.`);
  }
  return s;
}
