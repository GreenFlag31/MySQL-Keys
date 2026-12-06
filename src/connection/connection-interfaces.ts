import type { Connection } from 'mysql2/promise';
import type { input, output } from 'zod';
import type { TablesReply, TablesRequest } from '../tables/tables-interfaces';
import type {
  connectionReplySchemas,
  connectionRequestSchemas,
  savedConnectionSchema,
  storedConnectionSchema,
} from './connection-validation';

type RequestSchemas = typeof connectionRequestSchemas;
type ReplySchemas = typeof connectionReplySchemas;

export type SaveAndConnectRequest = output<RequestSchemas['save-and-connect']>;
export type StartConnectionRequest = SaveAndConnectRequest | output<RequestSchemas['connect-saved']>;
export type ConnectionRequest = input<RequestSchemas[keyof RequestSchemas]> | TablesRequest;
export type ConnectionReply = output<ReplySchemas[keyof ReplySchemas]> | TablesReply;
export type StoredConnection = output<typeof storedConnectionSchema>;
export type SavedConnection = output<typeof savedConnectionSchema>;
export type ConnectionCredentials = Pick<StoredConnection, 'host' | 'port' | 'user' | 'database' | 'password'>;
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'disconnecting' | 'error';

export interface ActiveConnection {
  mysql: Connection;
  tables: (request: TablesRequest) => Promise<TablesReply>;
}

export interface ConnectionWebviewApi {
  postMessage(message: ConnectionRequest): void;
}
