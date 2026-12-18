// Traduz o dialeto do BigQuery usado nas consultas da plataforma para o DuckDB.
// Cobre só o que as consultas usam; uma construção nova do BigQuery precisa de uma regra aqui.

export type Parametros = Record<string, string | number | boolean | null | string[]>;

function literal(v: Parametros[string] | undefined): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NULL";
  if (Array.isArray(v)) return v.length ? `[${v.map((x) => literal(x)).join(", ")}]` : "[]::VARCHAR[]";
  return `'${String(v).replaceAll("'", "''")}'`;
}

export function traduzir(sql: string, params: Parametros = {}): string {
  let s = sql;
  // `projeto.dataset.tabela` → tabela
  s = s.replace(/`[^`]*\.([A-Za-z0-9_]+)`/g, "$1");
  // coluna IN UNNEST(@lista) → list_contains(lista, coluna)
  s = s.replace(/([\w.]+)\s+(NOT\s+)?IN\s+UNNEST\(@(\w+)\)/gi, (_, col: string, nao: string | undefined, p: string) =>
    `${nao ? "NOT " : ""}list_contains(${literal(params[p])}, ${col})`);
  s = s.replace(/\bDATE\(@(\w+)\)/g, (_, p: string) => `CAST(${literal(params[p])} AS DATE)`);
  s = s.replace(/@(\w+)/g, (m, p: string) => (p in params ? literal(params[p]) : m));
  // Tipos
  s = s.replace(/\bAS FLOAT64\)/g, "AS DOUBLE)").replace(/\bAS STRING\)/g, "AS VARCHAR)").replace(/\bAS INT64\)/g, "AS BIGINT)");
  // Funções
  s = s.replace(/\bCOUNTIF\(/g, "count_if(");
  s = s.replace(/\bDATE_TRUNC\(([\w.]+),\s*WEEK\(MONDAY\)\)/g, "CAST(date_trunc('week', $1) AS DATE)");
  s = s.replace(/\bARRAY_AGG\(([\w.]+) ORDER BY ([\w.]+) DESC LIMIT 1\)\[OFFSET\(0\)\]/g, "arg_max($1, $2)");
  // Na demo os horários já estão em São Paulo
  s = s.replace(/\bDATETIME\(([\w.]+),\s*'America\/Sao_Paulo'\)/g, "$1");
  s = s.replace(/\bEXTRACT\(DAYOFWEEK FROM ([\w.]+)\)/g, "(dayofweek($1) + 1)");
  s = s.replace(/\bFORMAT_DATETIME\(('[^']*'),\s*([\w.]+)\)/g, "strftime($2, $1)");
  return s;
}
