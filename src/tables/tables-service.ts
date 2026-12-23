import { escapeId, Types } from "mysql2";
import type {
  Connection,
  FieldPacket,
  PreparedStatementInfo,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";
import { loadErTables } from "../er-diagram/er-diagram-service";
import type {
  ColumnRow,
  DatabaseRow,
  EditRecordRequest,
  EditablePage,
  InsertColumn,
  InsertRecordRequest,
  MySqlValue,
  PreviewRequest,
  RecordColumn,
  RecordPage,
  TablePreview,
  TableRow,
  TableSummary,
  TablesReply,
  TablesRequest,
} from "./tables-interfaces";
import { listColumns, loadTableMetadata, qualifyTable } from "./tables-metadata-service";
import { countRecords, loadDefaultRecordsPage, queryRecordsPage } from "./tables-pagination";
import { getCreateTarget, getRecordMutation, hasSingleTableSource } from "./tables-query-source";
import { RECORDS_PAGE_SIZE as PAGE_SIZE } from "./tables-validation";

const BINARY_TYPES = new Set([
  "binary",
  "varbinary",
  "bit",
  "tinyblob",
  "blob",
  "mediumblob",
  "longblob",
  "vector",
  "geometry",
  "point",
  "linestring",
  "polygon",
  "multipoint",
  "multilinestring",
  "multipolygon",
  "geometrycollection",
]);
const RESULT_TYPES = new Map<number, string>([
  [Types.TINY, "tinyint"],
  [Types.SHORT, "smallint"],
  [Types.LONG, "int"],
  [Types.LONGLONG, "bigint"],
  [Types.INT24, "mediumint"],
  [Types.NEWDECIMAL, "decimal"],
]);
const STRING_TYPES = new Map<number, [text: string, binary: string]>([
  [Types.VARCHAR, ["varchar", "varbinary"]],
  [Types.VAR_STRING, ["varchar", "varbinary"]],
  [Types.STRING, ["char", "binary"]],
  [Types.BLOB, ["text", "blob"]],
  [Types.TINY_BLOB, ["tinytext", "tinyblob"]],
  [Types.MEDIUM_BLOB, ["mediumtext", "mediumblob"]],
  [Types.LONG_BLOB, ["longtext", "longblob"]],
]);

/**
 * Run one request at a time. `USE` changes the database for the next query, and starting
 * a transaction ends any transaction already open on this connection.
 */
export function createTablesSession(connection: Connection, isReadOnly: () => boolean) {
  let queue: Promise<unknown> = Promise.resolve();
  let recordPage: RecordPage | undefined;

  async function run(request: TablesRequest): Promise<TablesReply> {
    const { requestId } = request;

    try {
      switch (request.type) {
        case "list-databases": {
          const [rows] = await connection.query<DatabaseRow[]>(
            `SELECT SCHEMA_NAME AS name
             FROM INFORMATION_SCHEMA.SCHEMATA
             WHERE SCHEMA_NAME NOT IN ('information_schema', 'mysql', 'performance_schema', 'sys')
             ORDER BY SCHEMA_NAME`,
          );
          return {
            type: "databases-loaded",
            requestId,
            databases: rows.map((row) => row.name),
            refreshedAt: Date.now(),
          };
        }
        case "list-tables":
          recordPage = undefined;
          return {
            type: "tables-loaded",
            requestId,
            ...(await listTables(connection, request.database)),
            refreshedAt: Date.now(),
          };
        case "load-er-diagram":
          return {
            type: "er-diagram-loaded",
            requestId,
            tables: await loadErTables(connection, request.database),
            refreshedAt: Date.now(),
          };
        case "create-database": {
          if (isReadOnly()) throw new Error("This environment is read-only.");

          const target = getCreateTarget(request.sql);
          if (target !== "DATABASE" && target !== "SCHEMA") {
            throw new Error("Enter a CREATE DATABASE statement.");
          }

          await connection.query(request.sql);
          return { type: "schema-created", requestId };
        }
        case "create-table": {
          if (isReadOnly()) throw new Error("This environment is read-only.");
          if (getCreateTarget(request.sql) !== "TABLE") {
            throw new Error("Enter a CREATE TABLE statement.");
          }

          await connection.query(`USE ${escapeId(request.database, true)}`);
          await connection.query(request.sql);
          return { type: "schema-created", requestId };
        }
        case "table-metadata":
          return {
            type: "table-metadata-loaded",
            requestId,
            metadata: await loadTableMetadata(connection, request.database, request.table),
          };
        case "delete-table": {
          if (isReadOnly()) throw new Error("This environment is read-only.");

          const tableName = qualifyTable(request.database, request.table);
          const object = request.kind === "view" ? "VIEW" : "TABLE";
          await connection.query(`DROP ${object} ${tableName}`);
          if (recordPage?.tableName === tableName) recordPage = undefined;
          return { type: "table-deleted", requestId };
        }
        case "preview-table": {
          const mutation = request.mutation && getRecordMutation(request.sql);
          if (mutation) {
            if (isReadOnly()) throw new Error("This environment is read-only.");
            if (!mutation.hasWhere && request.mutation !== "confirmed") {
              return { type: "record-query-confirmation-required", requestId, operation: mutation.operation };
            }

            await connection.query(`USE ${escapeId(request.database, true)}`);
            const [result] = await connection.execute<ResultSetHeader>(request.sql);
            recordPage = undefined;
            return { type: "record-query-executed", requestId, affectedRows: result.affectedRows };
          }

          const { reply, page } = isReadOnly()
            ? await loadReadOnlyPreview(connection, request)
            : await loadPreview(connection, request);
          recordPage = page;
          return reply;
        }
        case "edit-record":
        case "insert-record":
        case "delete-records": {
          if (isReadOnly()) throw new Error("This environment is read-only.");
          if (!recordPage) {
            throw new Error("Reload the page before changing records.");
          }

          const { tableName, editable, insertColumns } = recordPage;
          if (request.type === "insert-record") {
            if (!insertColumns) {
              throw new Error("Records cannot be added to this table with the form.");
            }
            await insertRecord(connection, tableName, insertColumns, request.values);
          } else {
            if (!editable) {
              throw new Error("Records in these results cannot be changed.");
            }
            if (request.type === "edit-record") {
              await saveRecord(connection, tableName, editable, request);
            } else await deleteRecords(connection, tableName, editable, request.rows);
          }

          recordPage = undefined;
          return {
            type: request.type === "delete-records" ? "records-deleted" : "record-saved",
            requestId,
          };
        }
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "MySQL request failed.";
      return { type: "tables-error", requestId, text };
    }
  }

  return (request: TablesRequest): Promise<TablesReply> => {
    const reply = queue.then(() => run(request));
    queue = reply;
    return reply;
  };
}

/**
 * Start a read-only transaction. Even a SELECT can call a function that writes to a table.
 */
async function loadReadOnlyPreview(connection: Connection, request: PreviewRequest) {
  try {
    await connection.query("START TRANSACTION READ ONLY");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ER_PARSE_ERROR") {
      throw new Error("This MySQL server does not support read-only transactions.");
    }
    throw error;
  }

  try {
    return await loadPreview(connection, request);
  } finally {
    await connection.rollback();
  }
}

async function listTables(connection: Connection, database: string) {
  const startedAt = performance.now();
  const [rows] = await connection.execute<TableRow[]>(
    `
    SELECT TABLE_NAME AS name,
           TABLE_TYPE AS type,
           TABLE_ROWS AS rowCount,
           DATA_LENGTH + INDEX_LENGTH AS sizeBytes
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = ?
    ORDER BY TABLE_NAME
  `,
    [database],
  );
  const queryDurationMs = performance.now() - startedAt;

  const tables = rows.map<TableSummary>(({ name, type, rowCount, sizeBytes }) => {
    if (type === "VIEW" || type === "SYSTEM VIEW") {
      return { name, kind: "view", rowCount: null, sizeBytes: null };
    }

    return {
      name,
      kind: "table",
      rowCount: rowCount === null ? null : Number(rowCount),
      sizeBytes: sizeBytes === null ? null : Number(sizeBytes),
    };
  });
  return { tables, queryDurationMs };
}

/**
 * Use the default query when SQL is empty. Allow row edits only if the result includes the full primary key.
 */
async function loadPreview(connection: Connection, request: PreviewRequest) {
  const { requestId, database, table, sql } = request;
  const tableName = qualifyTable(database, table);
  const metadata = await listColumns(connection, database, table);
  const columnsByName = new Map(metadata.map((column) => [column.name, column]));
  const keyColumns = metadata
    .filter((column) => column.primaryPosition !== null)
    .sort((first, second) => Number(first.primaryPosition) - Number(second.primaryPosition));

  const preview =
    sql === ""
      ? await loadDefaultRecordsPage(connection, tableName, request.page, keyColumns)
      : await loadCustomRecordsPage(connection, tableName, request);
  const {
    records,
    fields,
    page,
    hasNext,
    refreshedAt,
    queryDurationMs,
    tableTotalRows,
    selectsTableRows,
  } = preview;

  const primaryKey = keyColumns.map(({ name }) => ({
    name,
    index: fields.findIndex((field) => field.name === name),
  }));
  const isInnoDB = metadata[0]?.engine === "InnoDB";
  let rowWriteRestriction = "";
  if (!selectsTableRows)
    rowWriteRestriction = `To edit or delete rows, select columns by their original names from ${table} as the only source.`;
  else if (!primaryKey.length || primaryKey.some((key) => key.index < 0))
    rowWriteRestriction = "Include all primary key columns in the result to edit or delete rows.";
  else if (!isInnoDB) rowWriteRestriction = "Editing and deleting rows require an InnoDB table.";

  const { columns: insertColumns, restriction: insertRestriction } = describeInsert(
    metadata,
    isInnoDB,
  );

  const columns = fields.map((field) =>
    describeColumn(
      field,
      selectsTableRows ? columnsByName.get(field.name) : undefined,
      !rowWriteRestriction,
    ),
  );
  const rows = records.slice(0, PAGE_SIZE) as MySqlValue[][];
  const displayedRows = rows.map((row) => displayRecord(row, columns, fields));
  const reply: TablePreview = {
    type: "table-preview",
    requestId,
    page,
    tableColumns: metadata.map(({ name }) => name),
    columns,
    rows: displayedRows,
    rowWriteRestriction,
    insertRestriction,
    insertColumns,
    hasNext,
    tableTotalRows,
    refreshedAt,
    queryDurationMs,
  };
  const recordPage: RecordPage = {
    tableName,
    insertColumns: insertRestriction ? undefined : insertColumns,
    editable: rowWriteRestriction ? undefined : { columns, primaryKey, rows, displayedRows },
  };
  return { reply, page: recordPage };
}

/**
 * Page through the SELECT results. The total shown on screen still counts the whole table.
 */
async function loadCustomRecordsPage(
  connection: Connection,
  tableName: string,
  { database, table, page, sql }: PreviewRequest,
) {
  const customSql = sql.replace(/;$/, "");
  const source = `(\n${customSql}\n) AS records`;
  await connection.query(`USE ${escapeId(database, true)}`);

  const result = await queryRecordsPage(connection, source, page);
  const tableTotalRows = await countRecords(connection, tableName);
  const selectsTableRows = await usesOpenTable(
    connection,
    customSql,
    source,
    database,
    table,
    result.fields,
  );
  return { ...result, tableTotalRows, selectsTableRows };
}

async function describeQuery(connection: Connection, sql: string): Promise<FieldPacket[]> {
  try {
    const prepared = (await connection.prepare(sql)) as PreparedStatementInfo & {
      statement?: { columns: FieldPacket[] };
    };
    const columns = prepared.statement?.columns ?? [];
    await prepared.close();
    return columns;
  } catch {
    return [];
  }
}

/**
 * Check that the columns come from the open table before allowing edits.
 * `SELECT o.*` can include a join, and `o` can be an alias. Prepare the queries to check the original names.
 */
async function usesOpenTable(
  connection: Connection,
  sql: string,
  source: string,
  database: string,
  table: string,
  fields: FieldPacket[],
): Promise<boolean> {
  if (!hasSingleTableSource(sql)) return false;

  const originalFields = await describeQuery(connection, sql);
  if (originalFields.length !== fields.length) return false;
  if (
    !originalFields.every(
      (field, index) =>
        field.schema === database &&
        field.orgTable === table &&
        field.table === originalFields[0].table &&
        field.orgName === fields[index].name,
    )
  ) {
    return false;
  }

  const baseFields = await describeQuery(
    connection,
    `SELECT /*+ NO_MERGE(records) */ * FROM ${source}`,
  );
  return (
    baseFields.length === fields.length &&
    baseFields.every((field) => field.schema === database && field.orgTable === table)
  );
}

/**
 * Use the table columns for Add record, even when the SELECT shows a different set of columns.
 * MySQL also reports `COLUMN_DEFAULT = NULL` for required columns with no default.
 */
function describeInsert(metadata: ColumnRow[], isInnoDB: boolean) {
  const columns: InsertColumn[] = [];
  if (!isInnoDB) {
    return { columns, restriction: "Adding records requires an InnoDB table." };
  }

  for (const column of metadata) {
    if (/\b(?:VIRTUAL|STORED) GENERATED\b/.test(column.extra)) continue;

    const nullable = column.nullable === "YES";
    const optional =
      nullable || column.defaultValue !== null || column.extra.includes("auto_increment");
    const baseType = column.type.split(/[ (]/, 1)[0].toLowerCase();
    if (BINARY_TYPES.has(baseType)) {
      if (optional) continue;

      return {
        columns: [],
        restriction: `The required column "${column.name}" cannot be entered in the form.`,
      };
    }

    columns.push({
      name: column.name,
      type: column.type,
      nullable,
      optional,
      defaultsToNull: nullable && column.defaultValue === null,
    });
  }

  return { columns, restriction: "" };
}

/**
 * For a calculated column like `price * quantity AS total`, take the type from the query result.
 */
function describeColumn(
  field: FieldPacket,
  metadata: ColumnRow | undefined,
  canEdit: boolean,
): RecordColumn {
  const code = field.columnType ?? field.type;
  const typeNames = Types as typeof Types & Partial<Record<number, string>>;
  const resultType =
    code === undefined
      ? undefined
      : (RESULT_TYPES.get(code) ??
        STRING_TYPES.get(code)?.[field.characterSet === 63 ? 1 : 0] ??
        typeNames[code]?.toLowerCase());
  const type = metadata?.type ?? field.extendedTypeName ?? resultType ?? "unknown";
  const baseType = type.split(/[ (]/, 1)[0].toLowerCase();

  return {
    name: field.name,
    type,
    primary: Boolean(metadata?.primaryPosition),
    editable:
      canEdit &&
      Boolean(metadata) &&
      !/\b(?:VIRTUAL|STORED) GENERATED\b/.test(metadata?.extra ?? "") &&
      !BINARY_TYPES.has(baseType),
    nullable: metadata?.nullable === "YES",
  };
}

/**
 * Keep MySQL's JSON text as-is so copying a record preserves large integers.
 */
function displayRecord(
  row: MySqlValue[],
  columns: RecordColumn[],
  fields: FieldPacket[],
): TablePreview["rows"][number] {
  const cells = row.map((value) => {
    if (value === null) return null;
    if (Buffer.isBuffer(value)) return `Binary · ${value.length} B`;
    return typeof value === "object" ? JSON.stringify(value) : String(value);
  });

  const primaryKey: string[] = [];
  const properties = row.map((value, index) => {
    let json: string;
    if (typeof value === "string" && fields[index].columnType === Types.JSON) json = value;
    else if (Buffer.isBuffer(value)) json = JSON.stringify({ base64: value.toString("base64") });
    else json = JSON.stringify(typeof value === "bigint" ? String(value) : value);

    const { name, primary } = columns[index];
    if (primary) {
      const label = Buffer.isBuffer(value) ? `0x${value.toString("hex")}` : json;
      primaryKey.push(`${name} = ${label}`);
    }

    return `  ${JSON.stringify(name)}: ${json}`;
  });

  return { cells, json: `{\n${properties.join(",\n")}\n}`, primaryKey };
}

/**
 * Lock the row and check that it still matches what the user opened.
 * Read up to two rows to catch a key that matches more than one. Roll back if MySQL reports a warning.
 */
async function saveRecord(
  connection: Connection,
  tableName: string,
  page: EditablePage,
  { row, changes }: EditRecordRequest,
): Promise<void> {
  const record = page.rows[row];
  if (!record) throw new Error("This record is no longer available.");

  const assignments: string[] = [];
  const values: (string | null)[] = [];

  for (const { column, value } of changes) {
    const definition = page.columns[column];
    if (!definition?.editable || (value === null && !definition.nullable)) {
      throw new Error("One of these values cannot be edited.");
    }
    if (value === page.displayedRows[row].cells[column]) continue;

    assignments.push(`${escapeId(definition.name, true)} = ?`);
    values.push(value);
  }

  if (!assignments.length) return;

  const { where, keys } = recordKey(page, row);

  await connection.beginTransaction();
  try {
    const selectedColumns = page.columns.map(({ name }) => escapeId(name, true)).join(", ");
    const [current] = await connection.execute<RowDataPacket[][]>({
      sql: `SELECT ${selectedColumns} FROM ${tableName} WHERE ${where} LIMIT 2 FOR UPDATE`,
      rowsAsArray: true,
      jsonStrings: true,
      values: keys,
    });
    if (current.length !== 1 || JSON.stringify(current[0]) !== JSON.stringify(record)) {
      throw new Error("This record changed in MySQL. Reload the results before editing it again.");
    }

    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE ${tableName} SET ${assignments.join(", ")} WHERE ${where} LIMIT 1`,
      [...values, ...keys],
    );

    if (result.warningStatus)
      throw new Error("MySQL could not save the provided values without a warning.");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

/**
 * Compare BIGINT keys as `DECIMAL(20,0)` so `9007199254740992` and `9007199254740993`
 * still match different rows.
 */
function recordKey(page: EditablePage, row: number) {
  const record = page.rows[row];
  if (!record) throw new Error("This record is no longer available.");

  const keys = page.primaryKey.map(({ index }) => record[index] as string | number | Buffer);
  const where = page.primaryKey
    .map(({ name, index }, position) => {
      const column = escapeId(name, true);
      if (Buffer.isBuffer(keys[position])) return `${column} = CAST(? AS BINARY)`;

      const { type } = page.columns[index];
      const decimal = /^bigint\b/i.test(type) ? "20,0" : /^decimal\((\d+,\d+)\)/i.exec(type)?.[1];
      if (decimal) return `${column} = CAST(? AS DECIMAL(${decimal}))`;

      return `${column} = ?`;
    })
    .join(" AND ");

  return { keys, where };
}

/**
 * Let MySQL fill in fields left out of the INSERT. An empty list uses defaults for the whole row.
 */
async function insertRecord(
  connection: Connection,
  tableName: string,
  columns: InsertColumn[],
  entries: InsertRecordRequest["values"],
): Promise<void> {
  const inputs = new Map<number, string | null>();
  for (const { column, value } of entries) {
    const definition = columns[column];
    if (!definition || inputs.has(column) || (value === null && !definition.nullable)) {
      throw new Error("One of these values cannot be inserted.");
    }
    inputs.set(column, value);
  }

  const missing = columns.find((column, index) => !column.optional && !inputs.has(index));
  if (missing) throw new Error(`Enter a value for "${missing.name}".`);

  const names = [...inputs.keys()].map((index) => escapeId(columns[index].name, true));
  const values = [...inputs.values()];
  const placeholders = values.map(() => "?").join(", ");

  await connection.beginTransaction();
  try {
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO ${tableName} (${names.join(", ")}) VALUES (${placeholders})`,
      values,
    );
    if (result.warningStatus)
      throw new Error("MySQL could not insert this record without a warning.");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

/**
 * Keep each composite key in its own group, like `(a = 1 AND b = 2) OR (a = 3 AND b = 4)`.
 */
async function deleteRecords(
  connection: Connection,
  tableName: string,
  page: EditablePage,
  rows: number[],
): Promise<void> {
  const records = [...new Set(rows)].map((row) => recordKey(page, row));
  const where = records.map((record) => `(${record.where})`).join(" OR ");
  await connection.execute(
    `DELETE FROM ${tableName} WHERE ${where}`,
    records.flatMap((record) => record.keys),
  );
}
