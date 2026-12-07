import { z } from 'zod';

export const environmentIdSchema = z.enum(['DEV', 'ACC', 'PROD']);
export const environmentColorSchema = z.enum(['green', 'yellow', 'red', 'blue', 'purple', 'slate']);

export const environmentSchema = z.strictObject({
  id: environmentIdSchema,
  name: z.string().trim().min(1).max(32),
  color: environmentColorSchema,
  readOnly: z.boolean(),
});
