import { z } from 'zod';
import { connectSavedSchema, profileIdSchema } from './connection-validation';

export const recentConnectionIdsSchema = z.array(profileIdSchema);

export const connectionSidebarRequestSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.enum(['load-sidebar-connections', 'open-connection']) }),
  connectSavedSchema,
  z.strictObject({ type: z.enum(['edit', 'delete']), id: profileIdSchema }),
]);
