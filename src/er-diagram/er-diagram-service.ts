import type { Connection } from 'mysql2/promise';
import type { ForeignKeyRow } from '../tables/tables-interfaces';
import { groupForeignKeys, listForeignKeyRows } from '../tables/tables-metadata-service';
import type { ErColumnRow, ErIndexColumnRow, ErTable } from './er-diagram-interfaces';

/**
 * Loads base tables and their foreign keys, including references into other databases.
 * Cardinality stays unknown if the referenced columns have no matching unique key.
 */
export async function loadErTables(connection: Connection, database: string): Promise<ErTable[]> {
  const [columns] = await connection.execute<ErColumnRow[]>(
    `
    SELECT c.TABLE_NAME AS tableName, c.COLUMN_NAME AS name, c.COLUMN_TYPE AS type, c.IS_NULLABLE AS nullable,
           k.ORDINAL_POSITION AS primaryPosition
    FROM INFORMATION_SCHEMA.COLUMNS c
    JOIN INFORMATION_SCHEMA.TABLES t
      ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
    LEFT JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
      ON k.TABLE_SCHEMA = c.TABLE_SCHEMA AND k.TABLE_NAME = c.TABLE_NAME
     AND k.COLUMN_NAME = c.COLUMN_NAME AND k.CONSTRAINT_NAME = 'PRIMARY'
    WHERE c.TABLE_SCHEMA = ? AND t.TABLE_TYPE = 'BASE TABLE'
    ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION
    `,
    [database],
  );

  const tables = new Map<string, ErTable>();
  for (const { tableName, name, type, primaryPosition, nullable } of columns) {
    let table = tables.get(tableName);
    if (!table) {
      table = { name: tableName, columns: [], foreignKeys: [] };
      tables.set(tableName, table);
    }
    table.columns.push({ name, type, primary: primaryPosition !== null, nullable: nullable === 'YES' });
  }
  if (!tables.size) return [];

  const foreignKeyRows = await listForeignKeyRows(connection, database);
  if (!foreignKeyRows.length) return [...tables.values()];

  const uniqueIndexes = await listUniqueIndexes(connection, database);
  const keysByTable = new Map<string, ForeignKeyRow[]>();
  for (const row of foreignKeyRows) {
    const keys = keysByTable.get(row.tableName);
    if (keys) keys.push(row);
    else keysByTable.set(row.tableName, [row]);
  }
  for (const [name, table] of tables) {
    const sourceIndexes = uniqueIndexes.get(JSON.stringify([database, name]));
    table.foreignKeys = groupForeignKeys(keysByTable.get(name) ?? []).map(key => {
      const targetIndexes = uniqueIndexes.get(JSON.stringify([key.referencedDatabase, key.referencedTable]));
      if (!hasUniqueKey(targetIndexes, key.referencedColumns)) return { ...key, cardinality: null };

      return { ...key, cardinality: hasUniqueKey(sourceIndexes, key.columns) ? '1:1' : '1:N' };
    });
  }

  return [...tables.values()];
}

async function listUniqueIndexes(connection: Connection, database: string) {
  const [rows] = await connection.execute<ErIndexColumnRow[]>(
    `
    SELECT TABLE_SCHEMA AS databaseName, TABLE_NAME AS tableName, INDEX_NAME AS indexName, COLUMN_NAME AS columnName
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = ? AND NON_UNIQUE = 0
    UNION ALL
    SELECT s.TABLE_SCHEMA, s.TABLE_NAME, s.INDEX_NAME, s.COLUMN_NAME
    FROM INFORMATION_SCHEMA.STATISTICS s
    JOIN (
      SELECT DISTINCT REFERENCED_TABLE_SCHEMA AS databaseName, REFERENCED_TABLE_NAME AS tableName
      FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_SCHEMA <> TABLE_SCHEMA
    ) targets ON targets.databaseName = s.TABLE_SCHEMA AND targets.tableName = s.TABLE_NAME
    WHERE s.NON_UNIQUE = 0
    `,
    [database, database],
  );

  const indexesByTable = new Map<string, Map<string, (string | null)[]>>();
  for (const { databaseName, tableName, indexName, columnName } of rows) {
    const id = JSON.stringify([databaseName, tableName]);
    let indexes = indexesByTable.get(id);
    if (!indexes) {
      indexes = new Map();
      indexesByTable.set(id, indexes);
    }

    const columns = indexes.get(indexName);
    if (columns) columns.push(columnName);
    else indexes.set(indexName, [columnName]);
  }
  return indexesByTable;
}

/** `UNIQUE (club_id)` also makes `(club_id, season_id)` unique. The reverse can allow several rows per club. */
function hasUniqueKey(indexes: Map<string, (string | null)[]> | undefined, columns: string[]): boolean {
  if (!indexes) return false;

  for (const index of indexes.values()) {
    if (index.every(column => column !== null && columns.includes(column))) return true;
  }
  return false;
}
