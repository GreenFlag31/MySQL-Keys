import type { Connection } from 'mysql2/promise';
import type { ForeignKeyRow } from '../tables/tables-interfaces';
import { groupForeignKeys, listForeignKeyRows } from '../tables/tables-metadata-service';
import type { ErColumnRow, ErTable } from './er-diagram-interfaces';

export async function loadErTables(connection: Connection, database: string): Promise<ErTable[]> {
  const [columns] = await connection.execute<ErColumnRow[]>(
    `
    SELECT c.TABLE_NAME AS tableName, c.COLUMN_NAME AS name, c.COLUMN_TYPE AS type,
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
  for (const { tableName, name, type, primaryPosition } of columns) {
    let table = tables.get(tableName);
    if (!table) {
      table = { name: tableName, columns: [], foreignKeys: [] };
      tables.set(tableName, table);
    }
    table.columns.push({ name, type, primary: primaryPosition !== null });
  }
  if (!tables.size) return [];

  // Deux requêtes suffisent pour toute la base. Les contraintes gardent l’ordre de leurs colonnes.
  const keysByTable = new Map<string, ForeignKeyRow[]>();
  for (const row of await listForeignKeyRows(connection, database)) {
    const keys = keysByTable.get(row.tableName);
    if (keys) keys.push(row);
    else keysByTable.set(row.tableName, [row]);
  }
  for (const [name, table] of tables) {
    table.foreignKeys = groupForeignKeys(keysByTable.get(name) ?? []);
  }

  return [...tables.values()];
}
