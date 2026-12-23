import { createDecipheriv, createHash } from "node:crypto";
import { resolve } from "node:path";
import type { SecretStorage } from "vscode";
import type { SavedConnection, StoredConnection } from "../connection/connection-interfaces";
import { listSavedConnections, storeConnection } from "../connection/connection-service";
import { storedConnectionSchema } from "../connection/connection-validation";
import type { Environment, EnvironmentId } from "../environments/environment-interfaces";
import type {
  ConnectionImportPreview,
  ConnectionImportRow,
  ConnectionsImported,
} from "./connection-import-interfaces";
import {
  CWEIJAN_EXTENSION_ID,
  cweijanMementoSchema,
  cweijanProfileSchema,
  cweijanProfileTypeSchema,
  cweijanSshKeySchema,
} from "./connection-import-validation";

const CWEIJAN_PASSWORD_PREFIX = "dbclient_a$";

/** Reads both plain-text passwords and passwords in Database Client's encoded format. */
function decodePassword(password = ""): string {
  if (!password.startsWith(CWEIJAN_PASSWORD_PREFIX)) return password;

  const decipher = createDecipheriv("aes-128-cbc", "BDFHJLNPpnljhfdb", "qeO9xrUlSC7bK2s3");
  const encrypted = Buffer.from(password.slice(CWEIJAN_PASSWORD_PREFIX.length), "base64");
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

/** VS Code stores each extension's global state in one `ItemTable` row, keyed by extension ID. */
async function readCweijanProfiles(globalStoragePath: string): Promise<Record<string, unknown>> {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(resolve(globalStoragePath, "..", "state.vscdb"), {
    readOnly: true,
  });

  try {
    const row = database
      .prepare("SELECT value FROM ItemTable WHERE key = ?")
      .get(CWEIJAN_EXTENSION_ID);
    if (!row) return {};

    return cweijanMementoSchema.parse(JSON.parse(String(row.value)))["database.connections"];
  } finally {
    database.close();
  }
}

/** Imports a read-only profile only when it can keep that protection in its new environment. */
function toImportCandidate(
  id: string,
  value: unknown,
  defaultEnvironment: Environment,
  readOnlyEnvironment: Environment | undefined,
) {
  const parsed = cweijanProfileSchema.safeParse(value);
  if (!parsed.success) return;

  const profile = parsed.data;
  if (profile.useHTTPProxy || profile.useSocksProxy) return;

  const environment = profile.readonly ? readOnlyEnvironment : defaultEnvironment;
  if (!environment) return;

  let sshTunnel: StoredConnection["sshTunnel"];
  if (profile.usingSSH) {
    const ssh = cweijanSshKeySchema.safeParse(profile.ssh);
    if (!ssh.success) return;

    const { host, port, username, privateKeyPath, passphrase } = ssh.data;
    sshTunnel = { host, port, user: username, privateKeyPath, passphrase };
  }

  const result = storedConnectionSchema.safeParse({
    id,
    label: profile.name || profile.host,
    environment: environment.id,
    host: profile.host,
    port: profile.port,
    user: profile.user,
    database: profile.database ?? "",
    password: profile.savePassword === "Never" ? "" : (profile.password ?? ""),
    sshTunnel,
    tls: profile.useSSL
      ? {
          caPath: profile.caPath || undefined,
          certPath: profile.clientCertPath || undefined,
          keyPath: profile.clientKeyPath || undefined,
        }
      : undefined,
  });
  if (result.success) return { profile: result.data, environment };
}

/** Treats two labels for the same MySQL account as duplicates unless they use different tunnels. */
function connectionTarget({ host, port, user, database, sshTunnel }: SavedConnection): string {
  return JSON.stringify([
    host.toLowerCase(),
    port,
    user,
    database,
    sshTunnel && [sshTunnel.host.toLowerCase(), sshTunnel.port, sshTunnel.user],
  ]);
}

export function createConnectionImport(secrets: SecretStorage, globalStoragePath: string) {
  const candidates = new Map<string, StoredConnection>();

  /** Derives IDs from the source extension and profile key so renaming an imported profile keeps it recognizable. */
  async function preview(
    getEnvironment: (id: EnvironmentId) => Environment,
  ): Promise<ConnectionImportPreview> {
    candidates.clear();
    const profiles = await readCweijanProfiles(globalStoragePath);
    const savedConnections = await listSavedConnections(secrets);

    const savedIds = new Set(savedConnections.map(({ id }) => id));
    const savedTargets = new Set(savedConnections.map(connectionTarget));
    const defaultEnvironment = getEnvironment("DEV");
    const readOnlyEnvironment = [
      getEnvironment("PROD"),
      defaultEnvironment,
      getEnvironment("ACC"),
    ].find(({ readOnly }) => readOnly);

    const rows: ConnectionImportRow[] = [];
    let unsupported = 0;
    let alreadySaved = 0;

    for (const [sourceKey, value] of Object.entries(profiles)) {
      if (!cweijanProfileTypeSchema.safeParse(value).success) continue;

      const id = createHash("sha256").update(`${CWEIJAN_EXTENSION_ID}:${sourceKey}`).digest("hex");
      if (savedIds.has(id)) {
        alreadySaved++;
        continue;
      }

      const candidate = toImportCandidate(id, value, defaultEnvironment, readOnlyEnvironment);
      if (!candidate) {
        unsupported++;
        continue;
      }

      const {
        profile,
        environment: { name, color },
      } = candidate;
      if (savedTargets.has(connectionTarget(profile))) {
        alreadySaved++;
        continue;
      }

      candidates.set(id, profile);
      const { label, host, port, user, database } = profile;
      rows.push({ id, label, host, port, user, database, environment: { name, color } });
    }

    rows.sort((first, second) => first.label.localeCompare(second.label));
    return {
      type: "connection-import-preview",
      rows,
      defaultEnvironmentName: defaultEnvironment.name,
      unsupported,
      alreadySaved,
    };
  }

  /** Saves profiles from the latest preview and keeps failed entries available for a retry. */
  async function save(ids: string[]): Promise<ConnectionsImported> {
    const connections: SavedConnection[] = [];
    let failed = 0;

    for (const id of new Set(ids)) {
      const profile = candidates.get(id);
      if (!profile) continue;

      const { id: _id, password, ...details } = profile;
      try {
        const connection = await storeConnection(
          secrets,
          { ...details, password: decodePassword(password) },
          id,
        );
        connections.push(connection);
        candidates.delete(id);
      } catch {
        failed++;
      }
    }

    return { type: "connections-imported", connections, failed };
  }

  return { preview, save };
}
