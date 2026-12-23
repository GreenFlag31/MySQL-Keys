import type { RecordQueryOperation } from "./tables-interfaces";

const SQL_TOKENS = /\/\*[\s\S]*?\*\/|--(?=[\x00-\x20\x7f])[^\r\n]*|#[^\r\n]*|`(?:``|[^`])*`|'(?:''|\\[\s\S]|[^'\\])*'|"(?:""|\\[\s\S]|[^"\\])*"|[\w$\u0080-\uFFFF]+|[^\s]/g;
const TABLE_SOURCE_END = new Set(["WHERE", "GROUP", "HAVING", "ORDER", "LIMIT", "FOR", "LOCK"]);
const MULTI_SOURCE_OPERATORS = new Set(["JOIN", "STRAIGHT_JOIN", "UNION", "INTERSECT", "EXCEPT"]);

/**
 * Skip regular comments before CREATE. Stop at an executable comment because MySQL runs the SQL inside it.
 */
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
 * Check the outer UPDATE or DELETE, including statements that start with a CTE.
 * A WHERE in a subquery, string, comment or qualified column name does not filter the mutation.
 */
export function getRecordMutation(sql: string): { operation: RecordQueryOperation; hasWhere: boolean } | undefined {
  let operation: RecordQueryOperation | undefined;
  let first = true;
  let depth = 0;
  let previous = "";

  for (const [token] of sql.matchAll(SQL_TOKENS)) {
    if (token.startsWith("/*") || token.startsWith("--") || token.startsWith("#")) continue;

    if (token === "(") depth++;
    else if (token === ")") depth--;
    if (depth !== 0) continue;
    if (token === ";") break;

    const word = token.toUpperCase();
    if (operation) {
      if (word === "WHERE" && previous !== ".") return { operation, hasWhere: true };
    } else if (word === "UPDATE" || word === "DELETE") {
      operation = word;
    } else if (first ? word !== "WITH" : word === "SELECT") {
      return;
    }
    first = false;
    previous = token;
  }

  if (operation) return { operation, hasWhere: false };
}

/**
 * Check for a single table in the main FROM clause. A subquery in WHERE is fine.
 * Treat executable comments, ambiguous quotes and parenthesized FROM sources as uncertain.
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
