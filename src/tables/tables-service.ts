import { escapeId, Types } from "mysql2";
import type {
  Connection,
  FieldPacket,
  PreparedStatementInfo,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";
import type {
  ColumnRow,
  DatabaseRow,
  EditRecordRequest,
  EditablePage,
  MySqlValue,
  PreviewRequest,
  RecordColumn,
  RecordCountRow,
  TablePreview,
  TableRow,
  TableSummary,
  TablesReply,
  TablesRequest,
} from "./tables-interfaces";
import { MAX_PREVIEW_PAGE } from "./tables-validation";

const PAGE_SIZE = 50;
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

export function createTablesSession(connection: Connection, isReadOnly: () => boolean) {
  let queue: Promise<unknown> = Promise.resolve();
  let editablePage: EditablePage | undefined;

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
          };
        }
        case "list-tables":
          editablePage = undefined;
          return {
            type: "tables-loaded",
            requestId,
            tables: await listTables(connection, request.database),
          };
        case "preview-table": {
          const { reply, editable } = isReadOnly()
            ? await loadReadOnlyPreview(connection, request)
            : await loadPreview(connection, request);
          editablePage = editable;
          return reply;
        }
        case "edit-record":
          if (isReadOnly()) throw new Error("This environment is read-only.");
          if (editablePage?.requestId !== request.previewId) {
            throw new Error("Reload the page before editing this record.");
          }
          await saveRecord(connection, editablePage, request);
          editablePage = undefined;
          return { type: "record-saved", requestId };
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "MySQL request failed.";
      return { type: "tables-error", requestId, text };
    }
  }

  return (request: TablesRequest): Promise<TablesReply> => {
    // Si l'utilisateur ouvre une autre table pendant un chargement, le nouvel aperçu attend.
    // Sur la même connexion, un START TRANSACTION clôt la transaction en cours,
    // et un USE change la base utilisée par les SELECT suivants.
    const reply = queue.then(() => run(request));
    queue = reply;
    return reply;
  };
}

async function loadReadOnlyPreview(connection: Connection, request: PreviewRequest) {
  // Un SELECT peut appeler une fonction MySQL qui tente de modifier une table.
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

async function listTables(connection: Connection, database: string): Promise<TableSummary[]> {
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

  return rows.map(({ name, type, rowCount, sizeBytes }) => {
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
}

async function loadPreview(
  connection: Connection,
  { requestId, database, table, page: requestedPage, sql }: PreviewRequest,
) {
  // `sales.eu`.`orders` cible bien une base nommée « sales.eu ».
  const tableName = `${escapeId(database, true)}.${escapeId(table, true)}`;
  // La webview envoie une chaîne vide pour ouvrir les résultats par défaut de la table.
  const isDefaultQuery = sql === "";
  const customSql = sql.replace(/;$/, "");
  const metadata = await listColumns(connection, database, table);
  if (!isDefaultQuery) await connection.query(`USE ${escapeId(database, true)}`);
  const source = isDefaultQuery ? tableName : `(\n${customSql}\n) AS records`;

  const columnsByName = new Map(metadata.map((column) => [column.name, column]));
  const keyColumns = metadata
    .filter((column) => column.primaryPosition !== null)
    .sort((first, second) => Number(first.primaryPosition) - Number(second.primaryPosition));
  const order = isDefaultQuery && keyColumns.length
    ? ` ORDER BY ${keyColumns.map((column) => escapeId(column.name, true)).join(", ")}`
    : "";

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
  const hasNext = records.length > PAGE_SIZE;

  // Seule la dernière page du SELECT par défaut permet de déduire le total de la table.
  // Une page vide après la première peut dépasser la fin.
  const tableTotalRows =
    isDefaultQuery && !hasNext && (offset === 0 || records.length > 0)
      ? String(offset + records.length)
      : await countRecords(connection, tableName);

  const selectsTableRows =
    isDefaultQuery || await usesOpenTable(connection, customSql, source, database, table, fields);

  const primaryKey = keyColumns.map(({ name }) => ({
    name,
    index: fields.findIndex((field) => field.name === name),
  }));
  let editRestriction = "";
  if (!selectsTableRows)
    editRestriction = "Editing requires columns from a single row of the open table.";
  else if (!primaryKey.length || primaryKey.some((key) => key.index < 0))
    editRestriction = "Editing requires a visible primary key.";
  else if (metadata[0]?.engine !== "InnoDB") editRestriction = "Editing requires an InnoDB table.";

  const columns = fields.map((field) =>
    describeColumn(field, selectsTableRows ? columnsByName.get(field.name) : undefined, !editRestriction),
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
    editRestriction,
    hasNext,
    tableTotalRows,
    refreshedAt,
    queryDurationMs,
  };
  const editable: EditablePage | undefined = editRestriction
    ? undefined
    : {
        requestId,
        tableName,
        columns,
        primaryKey,
        rows,
        displayedRows,
      };
  return { reply, editable };
}

async function describeQuery(connection: Connection, sql: string): Promise<FieldPacket[]> {
  try {
    const prepared = await connection.prepare(sql) as PreparedStatementInfo & {
      statement?: { columns: FieldPacket[] };
    };
    const columns = prepared.statement?.columns ?? [];
    await prepared.close();
    return columns;
  } catch {
    return [];
  }
}

async function usesOpenTable(
  connection: Connection,
  sql: string,
  source: string,
  database: string,
  table: string,
  fields: FieldPacket[],
): Promise<boolean> {
  // Le SELECT d'origine distingue les alias d'une auto-jointure.
  const originalFields = await describeQuery(connection, sql);
  if (originalFields.length !== fields.length) return false;
  if (!originalFields.every((field, index) =>
    field.schema === database &&
    field.orgTable === table &&
    field.table === originalFields[0].table &&
    field.orgName === fields[index].name,
  )) return false;

  // La requête est seulement préparée pour vérifier le nom réel de la table derrière un alias.
  const baseFields = await describeQuery(connection, `SELECT /*+ NO_MERGE(records) */ * FROM ${source}`);
  return baseFields.length === fields.length &&
    baseFields.every((field) => field.schema === database && field.orgTable === table);
}

async function findLastPage(connection: Connection, source: string): Promise<number> {
  const count = await countRecords(connection, source);
  if (count === null) throw new Error("Could not count records to open the last page.");

  const total = BigInt(count);
  if (total === 0n) return 0;

  // Avec 100 lignes et 50 lignes par page, le dernier index est 1.
  const page = (total - 1n) / BigInt(PAGE_SIZE);
  if (page > BigInt(MAX_PREVIEW_PAGE))
    throw new Error("The last page exceeds the supported page limit.");

  return Number(page);
}

async function countRecords(connection: Connection, source: string): Promise<string | null> {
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

async function listColumns(
  connection: Connection,
  database: string,
  table: string,
): Promise<ColumnRow[]> {
  const [rows] = await connection.execute<ColumnRow[]>(
    `
    SELECT c.COLUMN_NAME AS name, c.COLUMN_TYPE AS type, c.IS_NULLABLE AS nullable,
           c.EXTRA AS extra, k.ORDINAL_POSITION AS primaryPosition, t.ENGINE AS engine
    FROM INFORMATION_SCHEMA.COLUMNS c
    JOIN INFORMATION_SCHEMA.TABLES t
      ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
    LEFT JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
      ON k.TABLE_SCHEMA = c.TABLE_SCHEMA AND k.TABLE_NAME = c.TABLE_NAME
     AND k.COLUMN_NAME = c.COLUMN_NAME AND k.CONSTRAINT_NAME = 'PRIMARY'
    WHERE c.TABLE_SCHEMA = ? AND c.TABLE_NAME = ?
  `,
    [database, table],
  );
  return rows;
}

function describeColumn(
  field: FieldPacket,
  metadata: ColumnRow | undefined,
  canEdit: boolean,
): RecordColumn {
  const code = field.columnType ?? field.type;
  // Sans métadonnées de la table, on lit le type dans le résultat MySQL.
  // Par exemple, `price * quantity AS total` produit une colonne calculée.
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

  const properties = row.map((value, index) => {
    // Conserver les nombres d'un JSON MySQL sans repasser par JSON.parse/Number.
    let json: string;
    if (typeof value === "string" && fields[index].columnType === Types.JSON) json = value;
    else if (Buffer.isBuffer(value)) json = JSON.stringify({ base64: value.toString("base64") });
    else json = JSON.stringify(typeof value === "bigint" ? String(value) : value);
    return `  ${JSON.stringify(columns[index].name)}: ${json}`;
  });

  return { cells, json: `{\n${properties.join(",\n")}\n}` };
}

async function saveRecord(
  connection: Connection,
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

  const keys = page.primaryKey.map((key) => record[key.index] as string | number | Buffer);
  const where = page.primaryKey
    .map(
      ({ name }, index) =>
        `${escapeId(name, true)} = ${Buffer.isBuffer(keys[index]) ? "CAST(? AS BINARY)" : "?"}`,
    )
    .join(" AND ");

  await connection.beginTransaction();
  try {
    // Relire les colonnes affichées dans le même ordre, y compris si le SELECT n'en montre qu'une partie.
    const selectedColumns = page.columns.map(({ name }) => escapeId(name, true)).join(", ");
    const [current] = await connection.execute<RowDataPacket[][]>({
      sql: `SELECT ${selectedColumns} FROM ${page.tableName} WHERE ${where} LIMIT 2 FOR UPDATE`,
      rowsAsArray: true,
      jsonStrings: true,
      values: keys,
    });
    // La ligne doit encore correspondre à ce qui a été chargé avant l'ouverture de l'éditeur.
    if (current.length !== 1 || JSON.stringify(current[0]) !== JSON.stringify(record)) {
      throw new Error("This record changed in MySQL. Reload the results before editing it again.");
    }

    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE ${page.tableName} SET ${assignments.join(", ")} WHERE ${where} LIMIT 1`,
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
