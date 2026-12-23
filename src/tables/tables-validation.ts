import { z } from 'zod';

export const MAX_PREVIEW_PAGE = 100_000_000;
export const MAX_QUERY_LENGTH = 100_000;
export const RECORDS_PAGE_SIZE = 50;

/**
 * Send this ID back so the webview can match replies to requests.
 */
const requestId = z.number().int().positive();
const identifier = z.string().min(1);
const query = z.string().trim().max(MAX_QUERY_LENGTH);
const page = z.union([z.number().int().nonnegative().max(MAX_PREVIEW_PAGE), z.literal('last')]);
const recordIndex = z.number().int().nonnegative().max(RECORDS_PAGE_SIZE - 1);
const recordValues = z.array(z.strictObject({
  column: z.number().int().nonnegative(),
  value: z.string().nullable(),
}));

export const databaseFavoritesSchema = z.array(identifier);
export const setDatabaseFavoriteSchema = z.strictObject({
  type: z.literal('set-database-favorite'),
  database: identifier,
  favorite: z.boolean(),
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
  'load-er-diagram': z.strictObject({
    type: z.literal('load-er-diagram'),
    requestId,
    database: identifier,
  }),
  'create-database': z.strictObject({
    type: z.literal('create-database'),
    requestId,
    sql: query,
  }),
  'create-table': z.strictObject({
    type: z.literal('create-table'),
    requestId,
    database: identifier,
    sql: query,
  }),
  'table-metadata': z.strictObject({
    type: z.literal('table-metadata'),
    requestId,
    database: identifier,
    table: identifier,
  }),
  'delete-table': z.strictObject({
    type: z.literal('delete-table'),
    requestId,
    database: identifier,
    table: identifier,
    kind: z.enum(['table', 'view']),
  }),
  'preview-table': z.strictObject({
    type: z.literal('preview-table'),
    requestId,
    database: identifier,
    table: identifier,
    page,
    sql: query,
    /**
     * Only explicit runs from the SQL input may execute mutations. Refresh and pagination omit this field.
     */
    mutation: z.enum(['check', 'confirmed']).optional(),
  }),
  'edit-record': z.strictObject({
    type: z.literal('edit-record'),
    requestId,
    row: recordIndex,
    changes: recordValues.min(1),
  }),
  'insert-record': z.strictObject({
    type: z.literal('insert-record'),
    requestId,
    values: recordValues,
  }),
  'delete-records': z.strictObject({
    type: z.literal('delete-records'),
    requestId,
    rows: z.array(recordIndex).min(1).max(RECORDS_PAGE_SIZE),
  }),
};
