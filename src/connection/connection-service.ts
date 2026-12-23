import { randomBytes } from "node:crypto";
import type { SecretStorage } from "vscode";
import type {
  SavedConnection,
  StoredConnection,
  UpdateConnectionRequest,
} from "./connection-interfaces";
import { storedConnectionSchema } from "./connection-validation";

export const PROFILE_KEY_PREFIX = "mysqlConnection.profile.";

function savedConnection({ password: _password, tls: _tls, sshTunnel, ...profile }: StoredConnection): SavedConnection {
  if (!sshTunnel) return profile;

  const { passphrase: _passphrase, ...tunnelSettings } = sshTunnel;
  return { ...profile, sshTunnel: tunnelSettings };
}

export async function storeConnection(
  secrets: SecretStorage,
  details: Omit<StoredConnection, "id">,
  id = randomBytes(32).toString("hex"),
): Promise<SavedConnection> {
  const profile = { id, ...details };

  await secrets.store(PROFILE_KEY_PREFIX + id, JSON.stringify(profile));
  return savedConnection(profile);
}

/** Keeps omitted credentials and existing TLS settings when the connection form saves an edit. */
export async function updateConnection(
  secrets: SecretStorage,
  { type: _type, id, password, sshTunnel, ...details }: UpdateConnectionRequest,
): Promise<SavedConnection | undefined> {
  const current = await loadConnection(secrets, id);
  if (!current) return;

  const profile = {
    id,
    ...details,
    password: password ?? current.password,
    sshTunnel: sshTunnel && { ...sshTunnel, passphrase: sshTunnel.passphrase ?? current.sshTunnel?.passphrase },
    tls: current.tls,
  };
  await secrets.store(PROFILE_KEY_PREFIX + id, JSON.stringify(profile));

  return savedConnection(profile);
}

/** Skips a malformed or mismatched profile so the other saved connections can still load. */
export async function loadConnection(
  secrets: SecretStorage,
  id: string,
): Promise<StoredConnection | undefined> {
  const stored = await secrets.get(PROFILE_KEY_PREFIX + id);
  if (stored === undefined) return;

  try {
    const profile = storedConnectionSchema.safeParse(JSON.parse(stored));
    if (profile.success && profile.data.id === id) return profile.data;
  } catch {}
}

export async function listSavedConnections(
  secrets: SecretStorage,
): Promise<SavedConnection[]> {
  const keys = await secrets.keys();
  const profileKeys = keys.filter((key) => key.startsWith(PROFILE_KEY_PREFIX));
  const profiles = await Promise.all(
    profileKeys.map((key) =>
      loadConnection(secrets, key.slice(PROFILE_KEY_PREFIX.length)),
    ),
  );

  return profiles.flatMap(stored => stored ? [savedConnection(stored)] : []);
}
