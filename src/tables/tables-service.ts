import { escapeId } from 'mysql2';
import type { Connection, RowDataPacket } from 'mysql2/promise';
import type { DatabaseRow, TableRow, TableSummary, TablesReply, TablesRequest } from './tables-interfaces';

const previewLimit = 50;

export async function runTablesRequest(connection: Connection, request: TablesRequest): Promise<TablesReply> {
  const { requestId } = request;

  try {
    switch (request.type) {
      case 'list-databases': {
        const [rows] = await connection.query<DatabaseRow[]>(
          'SELECT SCHEMA_NAME AS name FROM INFORMATION_SCHEMA.SCHEMATA ORDER BY SCHEMA_NAME',
        );
        return { type: 'databases-loaded', requestId, databases: rows.map(row => row.name) };
      }

      case 'list-tables': {
        const tables = await listTables(connection, request.database);
        return { type: 'tables-loaded', requestId, tables };
      }

      case 'preview-table': {
        // Chaque nom est cité séparément : `sales.eu`.`orders` cible bien une base nommée « sales.eu ».
        const tableName = `${escapeId(request.database, true)}.${escapeId(request.table, true)}`;
        const [rows, fields] = await connection.query<RowDataPacket[][]>({
          sql: `SELECT * FROM ${tableName} LIMIT ${previewLimit}`,
          rowsAsArray: true,
        });
        return {
          type: 'table-preview',
          requestId,
          columns: fields.map(field => field.name),
          rows: rows.map(row => row.map(formatCell)),
        };
      }
    }
  } catch {
    const text = {
      'list-databases': 'Could not load databases.',
      'list-tables': 'Could not load tables.',
      'preview-table': 'Could not open this table. Check that you have permission to read it.',
    }[request.type];

    return { type: 'tables-error', requestId, text };
  }
}

async function listTables(connection: Connection, database: string): Promise<TableSummary[]> {
  const [rows] = await connection.execute<TableRow[]>(`
    SELECT TABLE_NAME AS name,
           TABLE_TYPE AS type,
           TABLE_ROWS AS rowCount,
           DATA_LENGTH + INDEX_LENGTH AS sizeBytes
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = ?
    ORDER BY TABLE_NAME
  `, [database]);

  return rows.map(({ name, type, rowCount, sizeBytes }) => {
    // Une vue est une requête nommée, sans stockage propre. MySQL distingue VIEW et SYSTEM VIEW (information_schema).
    if (type === 'VIEW' || type === 'SYSTEM VIEW') {
      return { name, kind: 'view', rowCount: null, sizeBytes: null };
    }

    return {
      name,
      kind: 'table',
      rowCount: rowCount === null ? null : Number(rowCount),
      sizeBytes: sizeBytes === null ? null : Number(sizeBytes),
    };
  });
}

function formatCell(value: unknown): string | null {
  if (value === null) return null;
  if (Buffer.isBuffer(value)) return `Binary · ${value.length} B`;

  const text = typeof value === 'object' && !(value instanceof Date)
    ? JSON.stringify(value)
    : String(value);

  return text.length > 500 ? `${text.slice(0, 500)}…` : text;
}
