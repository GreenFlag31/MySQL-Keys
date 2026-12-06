import { createHash } from "node:crypto";
import type { SecretStorage } from "vscode";
import type {
  SaveAndConnectRequest,
  SavedConnection,
  StoredConnection,
} from "./connection-interfaces";
import { storedConnectionSchema } from "./connection-validation";

const profileKeyPrefix = "mysqlConnection.profile.";

export async function storeConnection(
  secrets: SecretStorage,
  { type: _type, password, ...details }: SaveAndConnectRequest,
): Promise<SavedConnection> {
  const { label, environment, host, port, user, database } = details;

  // Le même profil garde son identifiant lorsque seul le mot de passe change.
  const id = createHash("sha256")
    .update(JSON.stringify([label, environment, host, port, user, database]))
    .digest("hex");
  const profile = { id, ...details };

  await secrets.store(profileKeyPrefix + id, JSON.stringify({ ...profile, password }));
  return profile;
}

export async function loadConnection(
  secrets: SecretStorage,
  id: string,
): Promise<StoredConnection | undefined> {
  const stored = await secrets.get(profileKeyPrefix + id);
  if (stored === undefined) return;

  try {
    const profile = storedConnectionSchema.safeParse(JSON.parse(stored));
    if (profile.success && profile.data.id === id) return profile.data;
  } catch {
    // Un profil illisible ne doit pas masquer les autres profils.
  }
}

export async function listSavedConnections(
  secrets: SecretStorage,
): Promise<SavedConnection[]> {
  const keys = await secrets.keys();
  const profileKeys = keys.filter((key) => key.startsWith(profileKeyPrefix));
  const profiles = await Promise.all(
    profileKeys.map((key) =>
      loadConnection(secrets, key.slice(profileKeyPrefix.length)),
    ),
  );

  return profiles.flatMap((stored) => {
    if (!stored) return [];

    const { password: _password, ...profile } = stored;
    return [profile];
  });
}
