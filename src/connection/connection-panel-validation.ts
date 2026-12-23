import { z } from 'zod';
import { openErDiagramSchema } from '../er-diagram/er-diagram-validation';
import { importConnectionsSchema, previewConnectionImportSchema } from '../import/connection-import-validation';
import { setDatabaseFavoriteSchema, tablesRequestSchemas } from '../tables/tables-validation';
import {
  choosePrivateKeySchema,
  connectSavedSchema,
  copyJsonSchema,
  deleteConnectionSchema,
  disconnectSchema,
  loadConnectionSettingsSchema,
  openNewTabSchema,
  saveAndConnectSchema,
  saveEnvironmentSchema,
  updateConnectionSchema,
} from './connection-validation';

const requestSchemas = {
  'choose-private-key': choosePrivateKeySchema,
  'connect-saved': connectSavedSchema,
  'copy-json': copyJsonSchema,
  'delete-connection': deleteConnectionSchema,
  disconnect: disconnectSchema,
  'import-connections': importConnectionsSchema,
  'load-connection-settings': loadConnectionSettingsSchema,
  'open-er-diagram': openErDiagramSchema,
  'open-new-tab': openNewTabSchema,
  'preview-connection-import': previewConnectionImportSchema,
  'save-and-connect': saveAndConnectSchema,
  'save-environment': saveEnvironmentSchema,
  'set-database-favorite': setDatabaseFavoriteSchema,
  'update-connection': updateConnectionSchema,
  ...tablesRequestSchemas,
};
const requestTypeSchema = z.object({ type: z.object(requestSchemas).keyof() });

/** Keeps the request type on validation errors so the webview can show feedback in the right form. */
export function parseConnectionPanelRequest(message: unknown) {
  const envelope = requestTypeSchema.safeParse(message);
  if (!envelope.success) return;

  const { type } = envelope.data;
  const request = requestSchemas[type].safeParse(message);

  if (!request.success) return { valid: false as const, type };
  return { valid: true as const, data: request.data };
}
