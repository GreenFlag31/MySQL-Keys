import { z } from 'zod';
import { setDatabaseFavoriteSchema, tablesRequestSchemas } from '../tables/tables-validation';

export const openErDiagramSchema = z.strictObject({
  type: z.literal('open-er-diagram'),
  database: z.string().min(1).optional(),
});

export const erDiagramRequestSchema = z.union([
  z.strictObject({ type: z.literal('initialize-er-diagram') }),
  tablesRequestSchemas['list-databases'],
  tablesRequestSchemas['load-er-diagram'],
  setDatabaseFavoriteSchema,
]);
