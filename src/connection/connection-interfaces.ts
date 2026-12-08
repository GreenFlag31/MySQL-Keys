import type { Connection } from 'mysql2/promise';
import type { input, output } from 'zod';
import type { Environment, EnvironmentId } from '../environments/environment-interfaces';
import type { TablesReply, TablesRequest } from '../tables/tables-interfaces';
import type { connectionRequestSchemas, storedConnectionSchema } from './connection-validation';

type RequestSchemas = typeof connectionRequestSchemas;

export type SaveAndConnectRequest = output<RequestSchemas['save-and-connect']>;
export type UpdateConnectionRequest = output<RequestSchemas['update-connection']>;
export type StartConnectionRequest = SaveAndConnectRequest | output<RequestSchemas['connect-saved']>;
export type ConnectionRequest = input<RequestSchemas[keyof RequestSchemas]> | TablesRequest;
export type StoredConnection = output<typeof storedConnectionSchema>;
export type SavedConnection = Omit<StoredConnection, 'password'>;
export type ConnectionDetails = Omit<SavedConnection, 'id'>;
export type ConnectionCredentials = Pick<StoredConnection, 'host' | 'port' | 'user' | 'database' | 'password'>;

export type ConnectionReply =
  | TablesReply
  | {
    type: 'connection-settings-loaded';
    environments: Environment[];
    connections?: SavedConnection[];
    activeProfileRemoved: boolean;
  }
  | { type: 'connection-saved'; connection: SavedConnection }
  | { type: 'connection-updated'; connection: SavedConnection }
  | { type: 'connection-update-error'; text: string }
  | { type: 'connection-deleted'; id: string }
  | { type: 'connection-delete-error'; text: string }
  | { type: 'environment-saved'; environment: Environment }
  | { type: 'environment-save-error'; text: string }
  | { type: 'connected'; id: string; database: string; environment: EnvironmentId }
  | { type: 'connection-target-changed'; title: string }
  | { type: 'disconnected' }
  | { type: 'connection-lost' }
  | { type: 'json-copied'; success: boolean }
  | { type: 'connect-error'; text: string };

export interface ActiveConnection extends Pick<SavedConnection, 'id' | 'label' | 'environment'> {
  selectedDatabase: string;
  mysql: Connection;
  tables: (request: TablesRequest) => Promise<TablesReply>;
}

export interface ConnectionWebviewApi {
  postMessage(message: ConnectionRequest): void;
}
