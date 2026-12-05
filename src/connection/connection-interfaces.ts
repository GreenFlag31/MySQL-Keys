import type { input, output } from 'zod';
import type { connectionReplySchema, connectionRequestSchema, connectRequestSchema } from './connection-validation';

export type ConnectRequest = output<typeof connectRequestSchema>;
export type ConnectionRequest = input<typeof connectionRequestSchema>;
export type ConnectionReply = output<typeof connectionReplySchema>;
