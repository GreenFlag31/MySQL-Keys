import type { Memento, SecretStorage } from "vscode";
import { createEnvironmentSettings } from "../environments/environment-settings";
import type { SidebarConnectionList } from "./connection-interfaces";
import { listSavedConnections, loadConnection } from "./connection-service";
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

export async function loadSidebarConnections(
  storage: Memento,
  secrets: SecretStorage,
): Promise<SidebarConnectionList> {
  const ids = readRecentIds(storage);
  const recent = (await Promise.all(ids.map((id) => loadConnection(secrets, id))))
    .filter((profile) => profile !== undefined);
  const source = recent.length ? "recent" : "saved";
  const profiles = source === "recent" ? recent : await listSavedConnections(secrets);
  if (source === "saved") {
    profiles.sort((first, second) => first.label.localeCompare(second.label));
  }

  const environments = createEnvironmentSettings(storage);

  // Seuls les identifiants sont mémorisés pour retrouver les noms et couleurs actuels.
  const connections = profiles.slice(0, SIDEBAR_CONNECTION_LIMIT).map((profile) => {
    const { id, label } = profile;
    const { name, color } = environments.get(profile.environment);
    return { id, label, environment: { name, color } };
  });

  return { source, connections };
}
