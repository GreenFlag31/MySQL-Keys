const SQL_TOKENS = /\/\*[\s\S]*?\*\/|--(?=[\x00-\x20\x7f])[^\r\n]*|#[^\r\n]*|`(?:``|[^`])*`|'(?:''|\\[\s\S]|[^'\\])*'|"(?:""|\\[\s\S]|[^"\\])*"|[\w$\u0080-\uFFFF]+|[^\s]/g;
const TABLE_SOURCE_END = new Set(["WHERE", "GROUP", "HAVING", "ORDER", "LIMIT", "FOR", "LOCK"]);
const MULTI_SOURCE_OPERATORS = new Set(["JOIN", "STRAIGHT_JOIN", "UNION", "INTERSECT", "EXCEPT"]);

/** Reads the target of an explicit CREATE statement. MySQL can run executable comments as SQL. */
export function getCreateTarget(sql: string): string | undefined {
  let create = false;
  for (const [token] of sql.matchAll(SQL_TOKENS)) {
    if (/^\/\*M?!/i.test(token)) return;
    if (token.startsWith("/*") || token.startsWith("--") || token.startsWith("#")) continue;
    if (create) return token.toUpperCase();
    if (token.toUpperCase() !== "CREATE") return;
    create = true;
  }
}

/**
 * Checks for a single top-level table. A subquery in WHERE is fine, while a parenthesized FROM source can hide several tables.
 * Executable comments and quotes whose meaning depends on SQL mode leave the source uncertain.
 */
export function hasSingleTableSource(sql: string): boolean {
  const topLevel: string[] = [];
  let depth = 0;

  for (const [token] of sql.matchAll(SQL_TOKENS)) {
    if (/^\/\*M?!/i.test(token)) return false;
    if (token.startsWith("/*") || token.startsWith("--") || token.startsWith("#")) continue;

    const first = token[0];
    if ((first === "'" || first === '"') && (token.length === 1 || token.includes(`\\${first}`))) return false;

    if (depth === 0) topLevel.push(token.toUpperCase());
    if (token === "(") depth++;
    if (token === ")") depth--;
  }

  const from = topLevel.indexOf("FROM");
  if (topLevel[0] !== "SELECT" || from < 0 || depth !== 0) return false;
  if (topLevel.some((token) => MULTI_SOURCE_OPERATORS.has(token))) return false;

  const source = topLevel[from + 1];
  if (!source || source === "(" || source === "{" || source === "LATERAL") return false;

  for (const token of topLevel.slice(from + 1)) {
    if (TABLE_SOURCE_END.has(token)) break;
    if (token === ",") return false;
  }

  return true;
}
