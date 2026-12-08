import type { RowDataPacket } from 'mysql2/promise';
import type { output } from 'zod';
import type { tablesRequestSchemas } from './tables-validation';

type RequestSchemas = typeof tablesRequestSchemas;

export type TablesRequest = output<RequestSchemas[keyof RequestSchemas]>;
export type PreviewRequest = output<RequestSchemas['preview-table']>;
export type EditRecordRequest = output<RequestSchemas['edit-record']>;

export type TablesReply =
  | TablePreview
  | { type: 'databases-loaded'; requestId: number; databases: string[] }
  | { type: 'tables-loaded'; requestId: number; tables: TableSummary[] }
  | { type: 'record-saved'; requestId: number }
  | { type: 'tables-error'; requestId: number; text: string };

export interface TableSummary {
  name: string;
  kind: 'table' | 'view';
  rowCount: number | null;
  sizeBytes: number | null;
}

export interface RecordColumn {
  name: string;
  type: string;
  primary: boolean;
  editable: boolean;
  nullable: boolean;
}

export interface TablePreview {
  type: 'table-preview';
  requestId: number;
  page: number;
  hasNext: boolean;
  tableTotalRows: string | null;
  refreshedAt: number;
  queryDurationMs: number;
  editRestriction: string;
  tableColumns: string[];
  columns: RecordColumn[];
  rows: { cells: (string | null)[]; json: string }[];
}

export interface DatabaseRow extends RowDataPacket {
  name: string;
}

export interface RecordCountRow extends RowDataPacket {
  totalRows: string | number;
}

export interface TableRow extends RowDataPacket {
  name: string;
  type: string;
  rowCount: number | string | null;
  sizeBytes: number | string | null;
}

export interface ColumnRow extends RowDataPacket {
  name: string;
  type: string;
  nullable: 'YES' | 'NO';
  extra: string;
  primaryPosition: number | null;
  engine: string | null;
}

export type MySqlValue = string | number | Buffer | null | bigint | object;

export interface EditablePage {
  requestId: number;
  tableName: string;
  columns: RecordColumn[];
  primaryKey: { name: string; index: number }[];
  rows: MySqlValue[][];
  displayedRows: TablePreview['rows'];
}
