import { escapeId } from "mysql2";
import type { Connection, RowDataPacket } from "mysql2/promise";
import type { ColumnRow, PreviewRequest, RecordCountRow } from "./tables-interfaces";
import { MAX_PREVIEW_PAGE, RECORDS_PAGE_SIZE as PAGE_SIZE } from "./tables-validation";

/**
 * Sort by the primary key when there is one. Quote names like `order` and `tenant.id`.
 * Get the total from the last page when it has rows. An empty first page means the table is empty.
 */
export async function loadDefaultRecordsPage(
  connection: Connection,
  tableName: string,
  page: PreviewRequest["page"],
  keyColumns: ColumnRow[],
) {
  const order = keyColumns.length
    ? ` ORDER BY ${keyColumns.map(({ name }) => escapeId(name, true)).join(", ")}`
    : "";
  const result = await queryRecordsPage(connection, tableName, page, order);
  const { records, hasNext } = result;

  const tableTotalRows =
    !hasNext && (result.page === 0 || records.length > 0)
      ? String(result.page * PAGE_SIZE + records.length)
      : await countRecords(connection, tableName);
  return { ...result, tableTotalRows, selectsTableRows: true };
}

/**
 * Fetch one extra row to see whether there is a next page.
 */
export async function queryRecordsPage(
  connection: Connection,
  source: string,
  requestedPage: PreviewRequest["page"],
  order = "",
) {
  const page = requestedPage === "last" ? await findLastPage(connection, source) : requestedPage;
  const offset = page * PAGE_SIZE;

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

/**
 * Page numbers start at zero. With 100 rows and 50 per page, the last index is 1.
 */
async function findLastPage(connection: Connection, source: string): Promise<number> {
  const count = await countRecords(connection, source);
  if (count === null) throw new Error("Could not count records to open the last page.");

  const total = Number(count);
  if (total === 0) return 0;

  const page = Math.floor((total - 1) / PAGE_SIZE);
  if (page > MAX_PREVIEW_PAGE)
    throw new Error("The last page exceeds the supported page limit.");

  return page;
}

/**
 * Keep the current page and the Next button usable if counting fails.
 */
export async function countRecords(connection: Connection, source: string): Promise<string | null> {
  try {
    const [[count]] = await connection.execute<RecordCountRow[]>(
      `SELECT COUNT(*) AS totalRows FROM ${source}`,
    );
    return String(count.totalRows);
  } catch {
    return null;
  }
}
