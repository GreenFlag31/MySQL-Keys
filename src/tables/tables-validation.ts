import { z } from 'zod';

export const MAX_PREVIEW_PAGE = 100_000_000;
export const MAX_QUERY_LENGTH = 100_000;

const requestId = z.number().int().positive();
const identifier = z.string().min(1).refine(name => !name.includes('\0'));
const page = z.union([z.number().int().nonnegative().max(MAX_PREVIEW_PAGE), z.literal('last')]);
const cellValue = z.string().nullable();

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
    sql: z.string().trim().max(MAX_QUERY_LENGTH).refine(sql => !sql.includes('\0')),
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
