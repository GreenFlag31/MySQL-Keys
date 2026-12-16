import { z } from 'zod';
import { environmentIdSchema, environmentSchema } from '../environments/environment-validation';

export const profileIdSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const portSchema = z.number().int().min(1).max(65_535);

const sshTunnelSchema = z.strictObject({
  host: z.string().trim().min(1),
  port: portSchema,
  user: z.string().trim().min(1),
  privateKeyPath: z.string().trim().min(1),
  passphrase: z.string().optional(),
});

const connectionDetailsSchema = z.strictObject({
  label: z.string().trim().min(1),
  environment: environmentIdSchema,
  host: z.string().trim().min(1),
  port: portSchema,
  user: z.string().trim().min(1),
  database: z.string(),
  sshTunnel: sshTunnelSchema.optional(),
});

export const storedConnectionSchema = connectionDetailsSchema.extend({
  id: profileIdSchema,
  password: z.string(),
  tls: z.strictObject({
    caPath: z.string().trim().min(1).optional(),
    certPath: z.string().trim().min(1).optional(),
    keyPath: z.string().trim().min(1).optional(),
  }).optional(),
});

export const saveAndConnectSchema = connectionDetailsSchema.extend({
  type: z.literal('save-and-connect'),
  password: z.string(),
});

export const updateConnectionSchema = connectionDetailsSchema.extend({
  type: z.literal('update-connection'),
  id: profileIdSchema,
  password: z.string().optional(),
});

export const connectSavedSchema = z.strictObject({
  type: z.literal('connect-saved'),
  id: profileIdSchema,
});

export const deleteConnectionSchema = z.strictObject({
  type: z.literal('delete-connection'),
  id: profileIdSchema,
});

export const openNewTabSchema = z.strictObject({ type: z.literal('open-new-tab') });

export const choosePrivateKeySchema = z.strictObject({
  type: z.literal('choose-private-key'),
  form: z.enum(['new', 'edit']),
});

export const loadConnectionSettingsSchema = z.strictObject({
  type: z.literal('load-connection-settings'),
  initialWebviewLoad: z.boolean().optional(),
});

export const saveEnvironmentSchema = z.strictObject({
  type: z.literal('save-environment'),
  environment: environmentSchema,
});

export const disconnectSchema = z.strictObject({ type: z.literal('disconnect') });
export const copyJsonSchema = z.strictObject({ type: z.literal('copy-json'), text: z.string() });
