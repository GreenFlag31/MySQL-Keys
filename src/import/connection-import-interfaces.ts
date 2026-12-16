import type { input } from 'zod';
import type { SavedConnection } from '../connection/connection-interfaces';
import type { Environment } from '../environments/environment-interfaces';
import type { importConnectionsSchema, previewConnectionImportSchema } from './connection-import-validation';

export type ConnectionImportRequest =
  | input<typeof previewConnectionImportSchema>
  | input<typeof importConnectionsSchema>;

export type ConnectionImportRow = Pick<SavedConnection, 'id' | 'label' | 'host' | 'port' | 'user' | 'database'> & {
  environment: Pick<Environment, 'name' | 'color'>;
};

export interface ConnectionImportPreview {
  type: 'connection-import-preview';
  rows: ConnectionImportRow[];
  defaultEnvironmentName: string;
  unsupported: number;
  alreadySaved: number;
}

export interface ConnectionsImported {
  type: 'connections-imported';
  connections: SavedConnection[];
  failed: number;
}

export type ConnectionImportReply =
  | ConnectionImportPreview
  | ConnectionsImported
  | { type: 'connection-import-error'; text: string };
