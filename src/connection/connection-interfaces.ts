import type { Connection } from 'mysql2/promise';
import type { ClientChannel } from 'ssh2';
import type { input, output } from 'zod';
import type { Environment, EnvironmentId } from '../environments/environment-interfaces';
import type { OpenErDiagramRequest } from '../er-diagram/er-diagram-interfaces';
import type { ConnectionImportReply, ConnectionImportRequest } from '../import/connection-import-interfaces';
import type { DatabaseFavoriteSaved, SetDatabaseFavoriteRequest, TablesReply, TablesRequest } from '../tables/tables-interfaces';
import type { CONNECTION_ERROR_MESSAGES } from './connection-errors';
import type {
  choosePrivateKeySchema,
  connectSavedSchema,
  copyJsonSchema,
  deleteConnectionSchema,
  disconnectSchema,
  loadConnectionSettingsSchema,
  openNewTabSchema,
  saveAndConnectSchema,
  saveEnvironmentSchema,
  storedConnectionSchema,
  updateConnectionSchema,
} from './connection-validation';

export type SaveAndConnectRequest = output<typeof saveAndConnectSchema>;
export type UpdateConnectionRequest = output<typeof updateConnectionSchema>;
export type StartConnectionRequest = SaveAndConnectRequest | output<typeof connectSavedSchema>;
export type ConnectionRequest =
  | input<typeof choosePrivateKeySchema>
  | input<typeof connectSavedSchema>
  | input<typeof copyJsonSchema>
  | input<typeof deleteConnectionSchema>
  | input<typeof disconnectSchema>
  | input<typeof loadConnectionSettingsSchema>
  | input<typeof openNewTabSchema>
  | input<typeof saveAndConnectSchema>
  | input<typeof saveEnvironmentSchema>
  | input<typeof updateConnectionSchema>
  | ConnectionImportRequest
  | OpenErDiagramRequest
  | SetDatabaseFavoriteRequest
  | TablesRequest;
export type StoredConnection = output<typeof storedConnectionSchema>;
export type SshTunnelCredentials = NonNullable<StoredConnection['sshTunnel']>;
export type VerifySshHost = (host: string, port: number, fingerprint: string) => Promise<void>;
export type SavedConnection = Omit<StoredConnection, 'password' | 'sshTunnel' | 'tls'> & {
  sshTunnel?: Omit<SshTunnelCredentials, 'passphrase'>;
};
export type ConnectionDetails = Omit<StoredConnection, 'id' | 'password' | 'tls'>;
export type ConnectionCredentials = Pick<StoredConnection, 'host' | 'port' | 'user' | 'database' | 'password' | 'sshTunnel' | 'tls'>;
export type ConnectionErrorCode = keyof typeof CONNECTION_ERROR_MESSAGES;
export type SshTunnelErrorCode = Extract<ConnectionErrorCode, `SSH_${string}`>;

export interface ConnectionProfileAction {
  type: 'edit' | 'delete';
  id: string;
}

export interface ConnectionPanelOptions {
  autoConnectProfileId?: string;
  onConnectionOpened: (id: string) => void;
  onSettingsChanged: () => void;
}

export interface SidebarConnection extends Pick<SavedConnection, 'id' | 'label'> {
  environment: Pick<Environment, 'name' | 'color'>;
}

export type ConnectionSidebarRequest =
  | { type: 'load-sidebar-connections' }
  | { type: 'open-connection' }
  | { type: 'connect-saved'; id: string }
  | ConnectionProfileAction;

export type ConnectionSidebarReply = { connections: SidebarConnection[] } | { error: true };

export type ConnectionReply =
  | TablesReply
  | DatabaseFavoriteSaved
  | ConnectionImportReply
  | {
    type: 'connection-settings-loaded';
    environments: Environment[];
    connections?: SavedConnection[];
    activeProfileRemoved: boolean;
    autoConnectProfileId?: string;
    profileAction?: ConnectionProfileAction;
  }
  | { type: 'connection-saved'; connection: SavedConnection }
  | { type: 'connection-updated'; connection: SavedConnection }
  | { type: 'connection-update-error'; text: string }
  | { type: 'connection-deleted'; id: string }
  | { type: 'connection-delete-error'; text: string }
  | { type: 'private-key-selected'; form: 'new' | 'edit'; path: string }
  | { type: 'environment-saved'; environment: Environment }
  | { type: 'environment-save-error'; text: string }
  | { type: 'connected'; id: string; database: string; environment: EnvironmentId; favoriteDatabases: string[] }
  | { type: 'connection-target-changed'; title: string }
  | { type: 'restore-focus' }
  | { type: 'disconnected' }
  | { type: 'connection-lost' }
  | { type: 'json-copied'; success: boolean }
  | { type: 'connect-error'; text: string };

export interface SshTunnel {
  stream: ClientChannel;
  close: () => void;
}

export interface MysqlSession {
  mysql: Connection;
  close: () => void;
}

export interface ActiveConnection extends Pick<SavedConnection, 'id' | 'label' | 'environment'> {
  selectedDatabase: string;
  close: () => void;
  handleTablesRequest: (request: TablesRequest) => Promise<TablesReply>;
}

export interface ConnectionWebviewApi {
  postMessage(message: ConnectionRequest): void;
}
