import { z } from 'zod';
import { tablesReplySchemas, tablesRequestSchemas } from '../tables/tables-validation';
import type { ConnectionReply } from './connection-interfaces';

const profileIdSchema = z.string().regex(/^[a-f0-9]{64}$/);
const usernameSchema = z.string().refine(user => user.trim().length > 0);

export const savedConnectionSchema = z.strictObject({
  id: profileIdSchema,
  label: z.string().trim().min(1),
  environment: z.enum(['DEV', 'ACC', 'PROD']),
  host: z.string().trim().min(1),
  port: z.number().int().min(1).max(65_535),
  user: usernameSchema,
  database: z.string(),
});

export const storedConnectionSchema = savedConnectionSchema.extend({ password: z.string() });

export const connectionRequestSchemas = {
  'save-and-connect': z.strictObject({
    type: z.literal('save-and-connect'),
    label: z.string().trim().min(1),
    environment: z.enum(['DEV', 'ACC', 'PROD']),
    host: z.string().trim().min(1),
    port: z.number().int().min(1).max(65_535),
    user: usernameSchema,
    database: z.string(),
    password: z.string(),
  }),
  'connect-saved': z.strictObject({
    type: z.literal('connect-saved'),
    id: profileIdSchema,
  }),
  'list-saved': z.strictObject({ type: z.literal('list-saved') }),
  disconnect: z.strictObject({ type: z.literal('disconnect') }),
  'copy-json': z.strictObject({ type: z.literal('copy-json'), text: z.string() }),
};

export const connectionReplySchemas = {
  'saved-connections': z.strictObject({
    type: z.literal('saved-connections'),
    connections: z.array(savedConnectionSchema),
  }),
  'connection-saved': z.strictObject({
    type: z.literal('connection-saved'),
    connection: savedConnectionSchema,
  }),
  connected: z.strictObject({
    type: z.literal('connected'),
    id: profileIdSchema,
    label: z.string(),
    database: z.string(),
  }),
  'saved-connections-error': z.strictObject({ type: z.literal('saved-connections-error') }),
  disconnected: z.strictObject({ type: z.literal('disconnected') }),
  'connection-lost': z.strictObject({ type: z.literal('connection-lost') }),
  'json-copied': z.strictObject({ type: z.literal('json-copied'), success: z.boolean() }),
  'connect-error': z.strictObject({
    type: z.literal('connect-error'),
    text: z.string(),
  }),
};

const requestSchemas = { ...connectionRequestSchemas, ...tablesRequestSchemas };
const replySchemas = { ...connectionReplySchemas, ...tablesReplySchemas };
const requestTypeSchema = z.object({ type: z.object(requestSchemas).keyof() });

export function parseConnectionRequest(message: unknown) {
  // Le type choisit le schéma strict. Par exemple, connect-saved accepte uniquement type et id.
  const envelope = requestTypeSchema.safeParse(message);
  if (!envelope.success) return;

  const { type } = envelope.data;
  const request = requestSchemas[type].safeParse(message);

  if (!request.success) return { valid: false as const, type };
  return { valid: true as const, data: request.data };
}

export function parseConnectionReply(reply: ConnectionReply): ConnectionReply {
  return replySchemas[reply.type].parse(reply);
}
