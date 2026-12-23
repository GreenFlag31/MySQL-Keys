import type { RowDataPacket } from 'mysql2/promise';
import type { output } from 'zod';
import type { ErTable } from '../er-diagram/er-diagram-interfaces';
import type { setDatabaseFavoriteSchema, tablesRequestSchemas } from './tables-validation';

type RequestSchemas = typeof tablesRequestSchemas;

export type TablesRequest = output<RequestSchemas[keyof RequestSchemas]>;
export type CreateSchemaRequest = output<RequestSchemas['create-database' | 'create-table']>;
export type CatalogActionRequest = output<RequestSchemas['table-metadata' | 'delete-table']>;
export type CatalogTable = Pick<output<RequestSchemas['delete-table']>, 'database' | 'table' | 'kind'>;
export type PreviewRequest = output<RequestSchemas['preview-table']>;
export type EditRecordRequest = output<RequestSchemas['edit-record']>;
export type InsertRecordRequest = output<RequestSchemas['insert-record']>;
export type DeleteRecordsRequest = output<RequestSchemas['delete-records']>;
export type SetDatabaseFavoriteRequest = output<typeof setDatabaseFavoriteSchema>;
export type RecordQueryOperation = 'UPDATE' | 'DELETE';

export interface RecordLoadOptions {
  afterDelete?: boolean;
  mutation?: PreviewRequest['mutation'];
  notice?: string;
}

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
  | { type: 'databases-loaded'; requestId: number; databases: string[]; refreshedAt: number }
  | { type: 'tables-loaded'; requestId: number; tables: TableSummary[]; refreshedAt: number; queryDurationMs: number }
  | { type: 'schema-created'; requestId: number }
  | { type: 'table-metadata-loaded'; requestId: number; metadata: TableMetadata }
  | { type: 'er-diagram-loaded'; requestId: number; tables: ErTable[]; refreshedAt: number }
  | { type: 'table-deleted'; requestId: number }
  | { type: 'record-saved'; requestId: number }
  | { type: 'records-deleted'; requestId: number }
  | { type: 'record-query-confirmation-required'; requestId: number; operation: RecordQueryOperation }
  | { type: 'record-query-executed'; requestId: number; affectedRows: number }
  | { type: 'tables-error'; requestId: number; text: string };

export interface TableSummary {
  name: string;
  kind: 'table' | 'view';
  rowCount: number | null;
  sizeBytes: number | null;
}

export interface TableMetadata {
  engine: string | null;
  collation: string | null;
  columns: TableMetadataColumn[];
  indexes: TableIndex[];
  foreignKeys: TableForeignKey[];
}

export interface TableMetadataColumn {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue: string | null;
  primary: boolean;
  extra: string;
}

export interface TableIndex {
  name: string;
  type: string;
  unique: boolean;
  parts: string[];
}

export interface TableForeignKey {
  name: string;
  columns: string[];
  referencedDatabase: string;
  referencedTable: string;
  referencedColumns: string[];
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
  collation: string | null;
}

export interface IndexRow extends RowDataPacket {
  Key_name: string;
  Index_type: string;
  Non_unique: number | string;
  Seq_in_index: number | string;
  Column_name: string | null;
  Sub_part: number | string | null;
  Expression?: string | null;
}

export interface ForeignKeyRow extends RowDataPacket {
  tableName: string;
  name: string;
  columnName: string;
  referencedDatabase: string;
  referencedTable: string;
  referencedColumn: string;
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
