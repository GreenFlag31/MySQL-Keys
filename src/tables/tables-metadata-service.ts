import { escapeId } from 'mysql2';
import type { Connection } from 'mysql2/promise';
import type { ColumnRow, ForeignKeyRow, IndexRow, TableForeignKey, TableIndex, TableMetadata } from './tables-interfaces';

/** Quotes each name separately so `sales.eu` can be a single database name. */
export function qualifyTable(database: string, table: string): string {
  return `${escapeId(database, true)}.${escapeId(table, true)}`;
}

export async function listColumns(connection: Connection, database: string, table: string): Promise<ColumnRow[]> {
  const [rows] = await connection.execute<ColumnRow[]>(
    `
    SELECT c.COLUMN_NAME AS name, c.COLUMN_TYPE AS type, c.IS_NULLABLE AS nullable,
           c.COLUMN_DEFAULT AS defaultValue, c.EXTRA AS extra,
           k.ORDINAL_POSITION AS primaryPosition, t.ENGINE AS engine, t.TABLE_COLLATION AS collation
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

/** Views expose columns and collation. Storage details and constraints belong to base tables. */
export async function loadTableMetadata(
  connection: Connection,
  database: string,
  table: string,
): Promise<TableMetadata> {
  const rows = await listColumns(connection, database, table);
  const first = rows[0];
  if (!first) throw new Error('Metadata for this table or view is unavailable.');

  const columns = rows.map(({ name, type, nullable, defaultValue, extra, primaryPosition }) => ({
    name,
    type,
    nullable: nullable === 'YES',
    defaultValue,
    extra,
    primary: primaryPosition !== null,
  }));
  const { engine, collation } = first;
  const indexes = engine ? await listIndexes(connection, qualifyTable(database, table)) : [];
  const foreignKeys = engine ? await listForeignKeys(connection, database, table) : [];
  return { engine, collation, columns, indexes, foreignKeys };
}

/** Uses the expression supplied by SHOW INDEX for functional index parts, when available. */
async function listIndexes(connection: Connection, tableName: string): Promise<TableIndex[]> {
  const [rows] = await connection.query<IndexRow[]>(`SHOW INDEX FROM ${tableName}`);
  const indexes = new Map<string, TableIndex>();

  for (const row of rows.sort((a, b) => Number(a.Seq_in_index) - Number(b.Seq_in_index))) {
    const name = row.Key_name;
    let index = indexes.get(name);
    if (!index) {
      index = { name, type: row.Index_type, unique: Number(row.Non_unique) === 0, parts: [] };
      indexes.set(name, index);
    }

    const part = row.Column_name ?? row.Expression ?? 'Expression';
    index.parts.push(row.Sub_part === null ? part : `${part}(${row.Sub_part})`);
  }
  return [...indexes.values()];
}

async function listForeignKeys(connection: Connection, database: string, table: string): Promise<TableForeignKey[]> {
  return groupForeignKeys(await listForeignKeyRows(connection, database, table));
}

export async function listForeignKeyRows(
  connection: Connection,
  database: string,
  table?: string,
): Promise<ForeignKeyRow[]> {
  const [rows] = await connection.execute<ForeignKeyRow[]>(
    `
    SELECT TABLE_NAME AS tableName, CONSTRAINT_NAME AS name, COLUMN_NAME AS columnName,
           REFERENCED_TABLE_SCHEMA AS referencedDatabase, REFERENCED_TABLE_NAME AS referencedTable,
           REFERENCED_COLUMN_NAME AS referencedColumn
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL${table === undefined ? '' : ' AND TABLE_NAME = ?'}
    ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION
    `,
    table === undefined ? [database] : [database, table],
  );
  return rows;
}

/** Groups the rows for each foreign key while keeping the column order from MySQL. */
export function groupForeignKeys(rows: ForeignKeyRow[]): TableForeignKey[] {
  const keys = new Map<string, TableForeignKey>();
  for (const { name, columnName, referencedDatabase, referencedTable, referencedColumn } of rows) {
    let key = keys.get(name);
    if (!key) {
      key = { name, columns: [], referencedDatabase, referencedTable, referencedColumns: [] };
      keys.set(name, key);
    }
    key.columns.push(columnName);
    key.referencedColumns.push(referencedColumn);
  }
  return [...keys.values()];
}
