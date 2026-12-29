import { z } from 'zod';
import { profileIdSchema } from './connection-validation';

export const recentConnectionIdsSchema = z.array(profileIdSchema);

/**
 * Read the profile fields and strip the extra context supplied by VS Code.
 */
export const recentConnectionMenuContextSchema = z.object({
  webviewSection: z.literal('recent-connection'),
  connectionId: profileIdSchema,
});

export const connectionSidebarRequestSchema = z.strictObject({
  type: z.enum(['load-sidebar-connections', 'open-connection', 'connect-saved']),
  id: profileIdSchema.optional(),
});
