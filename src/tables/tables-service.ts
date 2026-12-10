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
  InsertColumn,
  InsertRecordRequest,
  MySqlValue,
  PreviewRequest,
  RecordColumn,
  RecordCountRow,
  RecordPage,
  TablePreview,
  TableRow,
  TableSummary,
  TablesReply,
  TablesRequest,
} from "./tables-interfaces";
import { MAX_PREVIEW_PAGE, RECORDS_PAGE_SIZE as PAGE_SIZE } from "./tables-validation";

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
          };
        }
        case "list-tables":
          recordPage = undefined;
          return {
            type: "tables-loaded",
            requestId,
            tables: await listTables(connection, request.database),
          };
        case "preview-table": {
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
          if (recordPage?.requestId !== request.previewId) {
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

async function loadPreview(connection: Connection, request: PreviewRequest) {
  const { requestId, database, table, sql } = request;
  // `sales.eu`.`orders` cible bien une base nommée « sales.eu ».
  const tableName = `${escapeId(database, true)}.${escapeId(table, true)}`;
  const metadata = await listColumns(connection, database, table);
  const columnsByName = new Map(metadata.map((column) => [column.name, column]));
  const keyColumns = metadata
    .filter((column) => column.primaryPosition !== null)
    .sort((first, second) => Number(first.primaryPosition) - Number(second.primaryPosition));

  // La webview envoie une chaîne vide pour ouvrir les résultats par défaut de la table.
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
    rowWriteRestriction = "The results must contain columns from a single row of the open table.";
  else if (!primaryKey.length || primaryKey.some((key) => key.index < 0))
    rowWriteRestriction = "A visible primary key is required.";
  else if (!isInnoDB) rowWriteRestriction = "An InnoDB table is required.";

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
    requestId,
    tableName,
    insertColumns: insertRestriction ? undefined : insertColumns,
    editable: rowWriteRestriction ? undefined : { columns, primaryKey, rows, displayedRows },
  };
  return { reply, page: recordPage };
}

async function loadDefaultRecordsPage(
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

async function queryRecordsPage(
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
  if (
    !originalFields.every(
      (field, index) =>
        field.schema === database &&
        field.orgTable === table &&
        field.table === originalFields[0].table &&
        field.orgName === fields[index].name,
    )
  )
    return false;

  // La requête est seulement préparée pour vérifier le nom réel de la table derrière un alias.
  const baseFields = await describeQuery(
    connection,
    `SELECT /*+ NO_MERGE(records) */ * FROM ${source}`,
  );
  return (
    baseFields.length === fields.length &&
    baseFields.every((field) => field.schema === database && field.orgTable === table)
  );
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
           c.COLUMN_DEFAULT AS defaultValue, c.EXTRA AS extra,
           k.ORDINAL_POSITION AS primaryPosition, t.ENGINE AS engine
    FROM INFORMATION_SCHEMA.COLUMNS c
    JOIN INFORMATION_SCHEMA.TABLES t
      ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
    LEFT JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
      ON k.TABLE_SCHEMA = c.TABLE_SCHEMA AND k.TABLE_NAME = c.TABLE_NAME
     AND k.COLUMN_NAME = c.COLUMN_NAME AND k.CONSTRAINT_NAME = 'PRIMARY'
    WHERE c.TABLE_SCHEMA = ? AND c.TABLE_NAME = ?
    ORDER BY c.ORDINAL_POSITION
  `,
    [database, table],
  );
  return rows;
}

function describeInsert(metadata: ColumnRow[], isInnoDB: boolean) {
  const columns: InsertColumn[] = [];
  if (!isInnoDB) {
    return { columns, restriction: "Adding records requires an InnoDB table." };
  }

  // Le formulaire suit la table, même si le SELECT courant affiche d'autres colonnes.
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
      // MySQL renvoie aussi COLUMN_DEFAULT = NULL pour une colonne obligatoire sans défaut.
      defaultsToNull: nullable && column.defaultValue === null,
    });
  }

  return { columns, restriction: "" };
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

  const primaryKey: string[] = [];
  const properties = row.map((value, index) => {
    // Conserver les nombres d'un JSON MySQL sans repasser par JSON.parse/Number.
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
    // Relire les colonnes affichées dans le même ordre, y compris si le SELECT n'en montre qu'une partie.
    const selectedColumns = page.columns.map(({ name }) => escapeId(name, true)).join(", ");
    // Verrouiller la ligne avant l'UPDATE. LIMIT 2 permet de détecter une deuxième correspondance.
    const [current] = await connection.execute<RowDataPacket[][]>({
      sql: `SELECT ${selectedColumns} FROM ${tableName} WHERE ${where} LIMIT 2 FOR UPDATE`,
      rowsAsArray: true,
      jsonStrings: true,
      values: keys,
    });
    // La ligne doit encore correspondre à ce qui a été chargé avant l'ouverture de l'éditeur.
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

function recordKey(page: EditablePage, row: number) {
  const record = page.rows[row];
  if (!record) throw new Error("This record is no longer available.");

  const keys = page.primaryKey.map(({ index }) => record[index] as string | number | Buffer);
  const where = page.primaryKey
    .map(({ name, index }, position) => {
      const type = page.columns[index].type;
      const decimal = /^decimal\((\d+,\d+)\)/i.exec(type)?.[1];
      let parameter = "?";
      if (Buffer.isBuffer(keys[position])) parameter = "CAST(? AS BINARY)";
      // Avant MySQL 8.0.22, le type d'un paramètre préparé n'était pas déduit de la colonne.
      // Si la comparaison passe par DOUBLE, 9007199254740992 et 9007199254740993 peuvent être confondus.
      else if (/^bigint\b/i.test(type)) parameter = "CAST(? AS DECIMAL(20,0))";
      else if (decimal) parameter = `CAST(? AS DECIMAL(${decimal}))`;

      return `${escapeId(name, true)} = ${parameter}`;
    })
    .join(" AND ");

  return { keys, where };
}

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
    // Avec des listes vides, MySQL insère une ligne avec les valeurs par défaut de la table.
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

async function deleteRecords(
  connection: Connection,
  tableName: string,
  page: EditablePage,
  rows: number[],
): Promise<void> {
  const records = [...new Set(rows)].map((row) => recordKey(page, row));
  // Les parenthèses gardent chaque tuple de clé composite intact, par exemple (a = 1 AND b = 2).
  const where = records.map((record) => `(${record.where})`).join(" OR ");
  await connection.execute(
    `DELETE FROM ${tableName} WHERE ${where}`,
    records.flatMap((record) => record.keys),
  );
}
