import { z } from 'zod';

const requestId = z.number().int().positive();
const identifier = z.string().min(1).refine(name => !name.includes('\0'));

export const tableSummarySchema = z.strictObject({
  name: identifier,
  kind: z.enum(['table', 'view']),
  rowCount: z.number().nonnegative().nullable(),
  sizeBytes: z.number().nonnegative().nullable(),
});

export const tablesRequestSchemas = {
  'list-databases': z.strictObject({
    type: z.literal('list-databases'),
    requestId,
  }),
  'list-tables': z.strictObject({
    type: z.literal('list-tables'),
    requestId,
    database: identifier,
  }),
  'preview-table': z.strictObject({
    type: z.literal('preview-table'),
    requestId,
    database: identifier,
    table: identifier,
  }),
};

export const tablesReplySchemas = {
  'databases-loaded': z.strictObject({
    type: z.literal('databases-loaded'),
    requestId,
    databases: z.array(identifier),
  }),
  'tables-loaded': z.strictObject({
    type: z.literal('tables-loaded'),
    requestId,
    tables: z.array(tableSummarySchema),
  }),
  'table-preview': z.strictObject({
    type: z.literal('table-preview'),
    requestId,
    columns: z.array(z.string()),
    rows: z.array(z.array(z.string().nullable())),
  }),
  'tables-error': z.strictObject({
    type: z.literal('tables-error'),
    requestId,
    text: z.string(),
  }),
};
