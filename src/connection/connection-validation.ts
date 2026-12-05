import { z } from 'zod';

export const connectRequestSchema = z.strictObject({
  type: z.literal('connect'),
  host: z.string().trim().min(1),
  port: z.number().int().min(1).max(65_535),
  user: z.string().refine(user => user.trim().length > 0),
  password: z.string(),
  database: z.string(),
});

export const connectionRequestSchema = z.discriminatedUnion('type', [
  connectRequestSchema,
  z.strictObject({ type: z.literal('disconnect') }),
]);

export const connectionReplySchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('connected') }),
  z.strictObject({ type: z.literal('disconnected') }),
  z.strictObject({ type: z.literal('error'), text: z.string() }),
]);
