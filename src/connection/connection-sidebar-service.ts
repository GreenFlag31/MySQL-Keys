import type { Memento, SecretStorage } from "vscode";
import { createEnvironmentSettings } from "../environments/environment-settings";
import type { SidebarConnection } from "./connection-interfaces";
import { loadConnection } from "./connection-service";
import { recentConnectionIdsSchema } from "./connection-sidebar-validation";

const RECENT_KEY = "mysqlConnection.recentConnections";
const SIDEBAR_CONNECTION_LIMIT = 3;

function readRecentIds(storage: Memento): string[] {
  const parsed = recentConnectionIdsSchema.safeParse(storage.get(RECENT_KEY));
  return parsed.success ? parsed.data.slice(0, SIDEBAR_CONNECTION_LIMIT) : [];
}

export async function rememberRecentConnection(storage: Memento, id: string): Promise<void> {
  const recent = readRecentIds(storage);
  const updated = [id, ...recent.filter((previous) => previous !== id)].slice(0, SIDEBAR_CONNECTION_LIMIT);

  await storage.update(RECENT_KEY, updated);
}

/** Resolves recent profile IDs against the current connection labels and environment colors. */
export async function loadSidebarConnections(
  storage: Memento,
  secrets: SecretStorage,
): Promise<SidebarConnection[]> {
  const ids = readRecentIds(storage);
  const profiles = (await Promise.all(ids.map((id) => loadConnection(secrets, id))))
    .filter((profile) => profile !== undefined);
  const environments = createEnvironmentSettings(storage);

  return profiles.map((profile) => {
    const { id, label } = profile;
    const { name, color } = environments.get(profile.environment);
    return { id, label, environment: { name, color } };
  });
}
