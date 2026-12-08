import { z } from 'zod';
import { environmentIdSchema, environmentSchema } from '../environments/environment-validation';
import { tablesRequestSchemas } from '../tables/tables-validation';

const profileIdSchema = z.string().regex(/^[a-f0-9]{64}$/);
const usernameSchema = z.string().refine(user => user.trim().length > 0);
const portSchema = z.number().int().min(1).max(65_535);

const sshTunnelSchema = z.strictObject({
  host: z.string().trim().min(1),
  port: portSchema,
  user: z.string().trim().min(1),
  privateKeyPath: z.string().trim().min(1),
  passphrase: z.string().optional(),
});

const connectionDetailsSchema = z.strictObject({
  label: z.string().trim().min(1),
  environment: environmentIdSchema,
  host: z.string().trim().min(1),
  port: portSchema,
  user: usernameSchema,
  database: z.string(),
  sshTunnel: sshTunnelSchema.optional(),
});

export const storedConnectionSchema = connectionDetailsSchema.extend({
  id: profileIdSchema,
  password: z.string(),
});

export const connectionRequestSchemas = {
  'save-and-connect': connectionDetailsSchema.extend({
    type: z.literal('save-and-connect'),
    password: z.string(),
  }),
  'update-connection': connectionDetailsSchema.extend({
    type: z.literal('update-connection'),
    id: profileIdSchema,
    password: z.string().optional(),
  }),
  'connect-saved': z.strictObject({
    type: z.literal('connect-saved'),
    id: profileIdSchema,
  }),
  'delete-connection': z.strictObject({
    type: z.literal('delete-connection'),
    id: profileIdSchema,
  }),
  'open-new-tab': z.strictObject({ type: z.literal('open-new-tab') }),
  'choose-private-key': z.strictObject({
    type: z.literal('choose-private-key'),
    form: z.enum(['new', 'edit']),
  }),
  'load-connection-settings': z.strictObject({ type: z.literal('load-connection-settings') }),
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
