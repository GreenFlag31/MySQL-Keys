import { z } from 'zod';
import { profileIdSchema } from './connection-validation';

export const recentConnectionIdsSchema = z.array(profileIdSchema);

export const connectionSidebarRequestSchema = z.strictObject({
  type: z.enum(['load-sidebar-connections', 'open-connection', 'connect-saved']),
  id: profileIdSchema.optional(),
});
