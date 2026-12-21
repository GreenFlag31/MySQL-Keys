import { z } from 'zod';
import { portSchema, profileIdSchema } from '../connection/connection-validation';

export const CWEIJAN_EXTENSION_ID = 'cweijan.vscode-mysql-client2';

export const previewConnectionImportSchema = z.strictObject({
  type: z.literal('preview-connection-import'),
  source: z.string().pipe(z.literal(CWEIJAN_EXTENSION_ID)).optional(),
});

export const importConnectionsSchema = z.strictObject({
  type: z.literal('import-connections'),
  ids: z.array(profileIdSchema).min(1),
});

const sourcePortSchema = z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)]).pipe(portSchema);
const optionalText = z.string().trim().optional();

export const cweijanMementoSchema = z.object({
  'database.connections': z.record(z.string(), z.unknown()).default({}),
});

export const cweijanProfileTypeSchema = z.object({ dbType: z.literal('MySQL') });

export const cweijanProfileSchema = cweijanProfileTypeSchema.extend({
  name: optionalText,
  host: z.string().trim().min(1),
  port: sourcePortSchema.default(3306),
  user: z.string().trim().min(1),
  database: z.string().optional(),
  password: z.string().optional(),
  savePassword: optionalText,
  readonly: z.boolean().optional(),
  useHTTPProxy: z.boolean().optional(),
  useSocksProxy: z.boolean().optional(),
  useSSL: z.boolean().optional(),
  caPath: optionalText,
  clientCertPath: optionalText,
  clientKeyPath: optionalText,
  usingSSH: z.boolean().optional(),
  ssh: z.unknown().optional(),
});

export const cweijanSshKeySchema = z.object({
  type: z.enum(['privateKey', 'auto']),
  host: z.string().trim().min(1),
  port: sourcePortSchema.default(22),
  username: z.string().trim().min(1),
  privateKeyPath: z.string().trim().min(1),
  passphrase: z.string().optional(),
});
