import { escapeId } from "mysql2";
import type { Connection, RowDataPacket } from "mysql2/promise";
import type { ColumnRow, PreviewRequest, RecordCountRow } from "./tables-interfaces";
import { MAX_PREVIEW_PAGE, RECORDS_PAGE_SIZE as PAGE_SIZE } from "./tables-validation";

export async function loadDefaultRecordsPage(
  connection: Connection,
  tableName: string,
  page: PreviewRequest["page"],
  keyColumns: ColumnRow[],
) {
  // Les backticks permettent d'utiliser un mot réservé comme nom, par exemple order.
  // Avec true, un point fait partie du nom de la colonne.
  const order = keyColumns.length
    ? ` ORDER BY ${keyColumns.map(({ name }) => escapeId(name, true)).join(", ")}`
    : "";
  const result = await queryRecordsPage(connection, tableName, page, order);
  const { records, hasNext } = result;

  // La dernière page permet de déduire le total si elle est la première ou contient des lignes.
  const tableTotalRows =
    !hasNext && (result.page === 0 || records.length > 0)
      ? String(result.page * PAGE_SIZE + records.length)
      : await countRecords(connection, tableName);
  return { ...result, tableTotalRows, selectsTableRows: true };
}

export async function queryRecordsPage(
  connection: Connection,
  source: string,
  requestedPage: PreviewRequest["page"],
  order = "",
) {
  const page = requestedPage === "last" ? await findLastPage(connection, source) : requestedPage;
  const offset = page * PAGE_SIZE;

  // La ligne supplémentaire indique si une page suivante existe.
  const startedAt = performance.now();
  const [records, fields] = await connection.execute<RowDataPacket[][]>({
    sql: `SELECT * FROM ${source}${order} LIMIT ${PAGE_SIZE + 1} OFFSET ${offset}`,
    rowsAsArray: true,
    jsonStrings: true,
  });
  const queryDurationMs = performance.now() - startedAt;
  const refreshedAt = Date.now();
  return {
    records,
    fields,
    page,
    hasNext: records.length > PAGE_SIZE,
    refreshedAt,
    queryDurationMs,
  };
}

async function findLastPage(connection: Connection, source: string): Promise<number> {
  const count = await countRecords(connection, source);
  if (count === null) throw new Error("Could not count records to open the last page.");

  const total = Number(count);
  if (total === 0) return 0;

  // Avec 100 lignes et 50 lignes par page, le dernier index est 1.
  const page = Math.floor((total - 1) / PAGE_SIZE);
  if (page > MAX_PREVIEW_PAGE)
    throw new Error("The last page exceeds the supported page limit.");

  return page;
}

export async function countRecords(connection: Connection, source: string): Promise<string | null> {
  try {
    const [[count]] = await connection.execute<RecordCountRow[]>(
      `SELECT COUNT(*) AS totalRows FROM ${source}`,
    );
    return String(count.totalRows);
  } catch {
    // Une erreur de comptage laisse la page et sa pagination utilisables.
    return null;
  }
}
