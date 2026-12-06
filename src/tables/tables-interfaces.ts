import type { RowDataPacket } from 'mysql2/promise';
import type { output } from 'zod';
import type { tableSummarySchema, tablesReplySchemas, tablesRequestSchemas } from './tables-validation';

type RequestSchemas = typeof tablesRequestSchemas;
type ReplySchemas = typeof tablesReplySchemas;

export type TablesRequest = output<RequestSchemas[keyof RequestSchemas]>;
export type TablesReply = output<ReplySchemas[keyof ReplySchemas]>;
export type TableSummary = output<typeof tableSummarySchema>;

export interface DatabaseRow extends RowDataPacket {
  name: string;
}

export interface TableRow extends RowDataPacket {
  name: string;
  type: string;
  rowCount: number | string | null;
  sizeBytes: number | string | null;
}
