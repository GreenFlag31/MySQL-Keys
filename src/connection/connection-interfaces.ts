import type { Connection } from 'mysql2/promise';
import type { input, output } from 'zod';
import type { Environment, EnvironmentId } from '../environments/environment-interfaces';
import type { TablesReply, TablesRequest } from '../tables/tables-interfaces';
import type { connectionRequestSchemas, storedConnectionSchema } from './connection-validation';

type RequestSchemas = typeof connectionRequestSchemas;

export type SaveAndConnectRequest = output<RequestSchemas['save-and-connect']>;
export type StartConnectionRequest = SaveAndConnectRequest | output<RequestSchemas['connect-saved']>;
export type ConnectionRequest = input<RequestSchemas[keyof RequestSchemas]> | TablesRequest;
export type StoredConnection = output<typeof storedConnectionSchema>;
export type SavedConnection = Omit<StoredConnection, 'password'>;
export type ConnectionCredentials = Pick<StoredConnection, 'host' | 'port' | 'user' | 'database' | 'password'>;
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'disconnecting' | 'error';

export type ConnectionReply =
  | TablesReply
  | { type: 'saved-connections'; connections: SavedConnection[] }
  | { type: 'connection-saved'; connection: SavedConnection }
  | { type: 'environments-loaded'; environments: Environment[] }
  | { type: 'environment-saved'; environment: Environment }
  | { type: 'environment-save-error'; text: string }
  | { type: 'connected'; id: string; label: string; database: string; environment: EnvironmentId }
  | { type: 'saved-connections-error' }
  | { type: 'disconnected' }
  | { type: 'connection-lost' }
  | { type: 'json-copied'; success: boolean }
  | { type: 'connect-error'; text: string };

export interface ActiveConnection {
  mysql: Connection;
  tables: (request: TablesRequest) => Promise<TablesReply>;
}

export interface ConnectionWebviewApi {
  postMessage(message: ConnectionRequest): void;
}
