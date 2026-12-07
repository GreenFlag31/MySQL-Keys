import { z } from 'zod';
import { environmentIdSchema, environmentSchema } from '../environments/environment-validation';
import { tablesRequestSchemas } from '../tables/tables-validation';

const profileIdSchema = z.string().regex(/^[a-f0-9]{64}$/);
const usernameSchema = z.string().refine(user => user.trim().length > 0);

export const storedConnectionSchema = z.strictObject({
  id: profileIdSchema,
  label: z.string().trim().min(1),
  environment: environmentIdSchema,
  host: z.string().trim().min(1),
  port: z.number().int().min(1).max(65_535),
  user: usernameSchema,
  database: z.string(),
  password: z.string(),
});

export const connectionRequestSchemas = {
  'save-and-connect': storedConnectionSchema.omit({ id: true }).extend({
    type: z.literal('save-and-connect'),
  }),
  'connect-saved': z.strictObject({
    type: z.literal('connect-saved'),
    id: profileIdSchema,
  }),
  'list-saved': z.object({ type: z.literal('list-saved') }),
  'list-environments': z.object({ type: z.literal('list-environments') }),
  'save-environment': z.strictObject({
    type: z.literal('save-environment'),
    environment: environmentSchema,
  }),
  disconnect: z.object({ type: z.literal('disconnect') }),
  'copy-json': z.strictObject({ type: z.literal('copy-json'), text: z.string() }),
};

const requestSchemas = { ...connectionRequestSchemas, ...tablesRequestSchemas };
const requestTypeSchema = z.object({ type: z.object(requestSchemas).keyof() });

export function parseConnectionRequest(message: unknown) {
  const envelope = requestTypeSchema.safeParse(message);
  if (!envelope.success) return;

  const { type } = envelope.data;
  const request = requestSchemas[type].safeParse(message);

  if (!request.success) return { valid: false as const, type };
  return { valid: true as const, data: request.data };
}
