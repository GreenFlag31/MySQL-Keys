import type { RowDataPacket } from 'mysql2/promise';
import type { output } from 'zod';
import type { tableSummarySchema, tablesReplySchemas, tablesRequestSchemas } from './tables-validation';

type RequestSchemas = typeof tablesRequestSchemas;
type ReplySchemas = typeof tablesReplySchemas;

export type TablesRequest = output<RequestSchemas[keyof RequestSchemas]>;
export type TablesReply = output<ReplySchemas[keyof ReplySchemas]>;
export type TableSummary = output<typeof tableSummarySchema>;
export type TablePreview = output<ReplySchemas['table-preview']>;
export type RecordColumn = TablePreview['columns'][number];
export type PreviewRequest = output<RequestSchemas['preview-table']>;
export type EditRecordRequest = output<RequestSchemas['edit-record']>;

export interface DatabaseRow extends RowDataPacket {
  name: string;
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
