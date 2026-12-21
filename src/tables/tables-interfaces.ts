import type { RowDataPacket } from 'mysql2/promise';
import type { output } from 'zod';
import type { setDatabaseFavoriteSchema, tablesRequestSchemas } from './tables-validation';

type RequestSchemas = typeof tablesRequestSchemas;

export type TablesRequest = output<RequestSchemas[keyof RequestSchemas]>;
export type CreateSchemaRequest = output<RequestSchemas['create-database' | 'create-table']>;
export type PreviewRequest = output<RequestSchemas['preview-table']>;
export type EditRecordRequest = output<RequestSchemas['edit-record']>;
export type InsertRecordRequest = output<RequestSchemas['insert-record']>;
export type DeleteRecordsRequest = output<RequestSchemas['delete-records']>;
export type SetDatabaseFavoriteRequest = output<typeof setDatabaseFavoriteSchema>;

export interface DatabaseFavoriteSaved {
  type: 'database-favorite-saved';
  database: string;
  favorite: boolean;
}

export type RecordMutation =
  | Omit<EditRecordRequest, 'requestId'>
  | Omit<InsertRecordRequest, 'requestId'>
  | Omit<DeleteRecordsRequest, 'requestId'>;

export type TablesReply =
  | TablePreview
  | { type: 'databases-loaded'; requestId: number; databases: string[] }
  | { type: 'tables-loaded'; requestId: number; tables: TableSummary[]; queryDurationMs: number }
  | { type: 'schema-created'; requestId: number }
  | { type: 'record-saved'; requestId: number }
  | { type: 'records-deleted'; requestId: number }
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

export interface InsertColumn extends Pick<RecordColumn, 'name' | 'type' | 'nullable'> {
  optional: boolean;
  defaultsToNull: boolean;
}

export interface TablePreview {
  type: 'table-preview';
  requestId: number;
  page: number;
  hasNext: boolean;
  tableTotalRows: string | null;
  refreshedAt: number;
  queryDurationMs: number;
  rowWriteRestriction: string;
  insertRestriction: string;
  insertColumns: InsertColumn[];
  tableColumns: string[];
  columns: RecordColumn[];
  rows: { cells: (string | null)[]; json: string; primaryKey: string[] }[];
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
  defaultValue: string | null;
  extra: string;
  primaryPosition: number | null;
  engine: string | null;
}

export type MySqlValue = string | number | Buffer | null | bigint | object;

export interface EditablePage {
  columns: RecordColumn[];
  primaryKey: { name: string; index: number }[];
  rows: MySqlValue[][];
  displayedRows: TablePreview['rows'];
}

export interface RecordPage {
  tableName: string;
  insertColumns?: InsertColumn[];
  editable?: EditablePage;
}
