import { z } from 'zod';

const requestId = z.number().int().positive();
const identifier = z.string().min(1).refine(name => !name.includes('\0'));
const page = z.number().int().nonnegative().max(100_000_000);
const cellValue = z.string().nullable();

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
    page,
    sql: z.string().trim().max(100_000).refine(sql => !sql.includes('\0')),
  }),
  'edit-record': z.strictObject({
    type: z.literal('edit-record'),
    requestId,
    previewId: requestId,
    row: z.number().int().nonnegative(),
    changes: z.array(z.strictObject({
      column: z.number().int().nonnegative(),
      value: cellValue,
    })).min(1),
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
    page,
    hasNext: z.boolean(),
    editRestriction: z.string(),
    columns: z.array(z.strictObject({
      name: z.string(),
      type: z.string(),
      primary: z.boolean(),
      editable: z.boolean(),
      nullable: z.boolean(),
    })),
    rows: z.array(z.strictObject({ cells: z.array(cellValue), json: z.string() })),
  }),
  'record-saved': z.strictObject({
    type: z.literal('record-saved'),
    requestId,
  }),
  'tables-error': z.strictObject({
    type: z.literal('tables-error'),
    requestId,
    text: z.string(),
  }),
};
