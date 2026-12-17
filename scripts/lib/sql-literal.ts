/** Render parameterized SQL to a literal statement (for running through a SQL API such as the Supabase MCP). */
export function toSqlLiteral(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error("Non-finite number in SQL parameter");
    return String(v);
  }
  if (v instanceof Date) return "'" + v.toISOString() + "'";
  if (Array.isArray(v)) return "ARRAY[" + v.map(toSqlLiteral).join(",") + "]::text[]";
  if (typeof v === "string") return "'" + v.replace(/'/g, "''") + "'";
  throw new Error("Unsupported SQL parameter type: " + typeof v);
}

export function renderSql(sql: string, params: unknown[] = []): string {
  return sql.replace(/\$(\d+)/g, (_m, n: string) => {
    const i = Number(n) - 1;
    if (i < 0 || i >= params.length) throw new Error("Missing SQL parameter $" + n);
    return toSqlLiteral(params[i]);
  });
}
