import { env, Uri, ViewColumn, window, type ExtensionContext, type WebviewPanel } from "vscode";
import type { Environment } from "../environments/environment-interfaces";
import { createEnvironmentSettings } from "../environments/environment-settings";
import type { TablesRequest } from "../tables/tables-interfaces";
import { createTablesSession } from "../tables/tables-service";
import type {
  ActiveConnection,
  ConnectionReply,
  StartConnectionRequest,
  StoredConnection,
  UpdateConnectionRequest,
} from "./connection-interfaces";
import { connectionError, connectToMysql } from "./connection-mysql";
import { listSavedConnections, loadConnection, storeConnection, updateConnection } from "./connection-service";
import { parseConnectionRequest } from "./connection-validation";
import { connectionView } from "./connection-view";

export function openConnectionPanel({ extensionUri, secrets, globalState }: ExtensionContext): WebviewPanel {
  const styles = Uri.joinPath(extensionUri, "src", "connection");
  const scripts = Uri.joinPath(extensionUri, "out", "connection");
  const environmentStyles = Uri.joinPath(extensionUri, "src", "environments");
  const environmentScripts = Uri.joinPath(extensionUri, "out", "environments");
  const tableStyles = Uri.joinPath(extensionUri, "src", "tables");
  const tableScripts = Uri.joinPath(extensionUri, "out", "tables");
  const basecoat = Uri.joinPath(extensionUri, "node_modules", "basecoat-css", "dist");
  const panel = window.createWebviewPanel(
    "mysqlConnection",
    "MySQL Connection",
    ViewColumn.Active,
    {
      enableScripts: true,
      localResourceRoots: [styles, scripts, environmentStyles, environmentScripts, tableStyles, tableScripts, basecoat],
      retainContextWhenHidden: true,
    },
  );

  let session: ActiveConnection | "connecting" | "closed" | undefined;
  const environments = createEnvironmentSettings(globalState);

  async function saveEnvironment(environment: Environment): Promise<void> {
    try {
      await environments.save(environment);
      postReply({ type: "environment-saved", environment });
    } catch {
      postReply({ type: "environment-save-error", text: "Could not save this environment." });
    }
  }

  async function showSavedConnections(): Promise<void> {
    try {
      const connections = await listSavedConnections(secrets);
      postReply({ type: "saved-connections", connections });
    } catch {
      postReply({ type: "saved-connections-error" });
    }
  }

  async function resolveConnection(
    request: StartConnectionRequest,
  ): Promise<StoredConnection | undefined> {
    try {
      if (request.type === "save-and-connect") {
        const profile = await storeConnection(secrets, request);
        postReply({ type: "connection-saved", connection: profile });
        return { ...profile, password: request.password };
      }

      const profile = await loadConnection(secrets, request.id);
      if (!profile) {
        postReply({ type: "connect-error", text: "This saved connection could not be found." });
      }
      return profile;
    } catch {
      const text =
        request.type === "save-and-connect"
          ? "Could not save this connection."
          : "Could not read the saved connection.";
      postReply({ type: "connect-error", text });
    }
  }

  async function onConnect(request: StartConnectionRequest): Promise<void> {
    if (session === "connecting" || session === "closed") return;

    disconnect();
    session = "connecting";

    try {
      const profile = await resolveConnection(request);
      if (!profile || session !== "connecting") return;

      const mysql = await connectToMysql(profile);
      if (session !== "connecting") {
        // La connexion peut aboutir après la fermeture manuelle de l’onglet.
        mysql.destroy();
        return;
      }

      session = {
        id: profile.id,
        mysql,
        tables: createTablesSession(mysql, () => environments.get(profile.environment).readOnly),
      };
      mysql.on("error", onConnectionLost);
      postReply({
        type: "connected",
        id: profile.id,
        database: profile.database,
        environment: profile.environment,
      });
    } catch (error) {
      postReply({ type: "connect-error", text: connectionError(error) });
    } finally {
      if (session === "connecting") session = undefined;
    }
  }

  async function saveProfileChanges(request: UpdateConnectionRequest): Promise<void> {
    try {
      const profile = await updateConnection(secrets, request);
      if (!profile) {
        postReply({ type: "connection-update-error", text: "This saved connection could not be found." });
        return;
      }

      if (typeof session === "object" && session.id === profile.id) {
        disconnect();
      }

      postReply({ type: "connection-updated", connection: profile });
    } catch {
      postReply({ type: "connection-update-error", text: "Could not update this connection." });
    }
  }

  async function showTableData(request: TablesRequest): Promise<void> {
    const active = session;
    if (typeof active !== "object") return;

    const reply = await active.tables(request);
    // La connexion peut être coupée puis rouverte pendant la requête.
    if (session === active) postReply(reply);
  }

  function onConnectionLost(): void {
    closeConnection();
    postReply({ type: "connection-lost" });
  }

  function closeConnection(): void {
    if (typeof session !== "object") return;

    const { mysql } = session;
    session = undefined;
    mysql.off("error", onConnectionLost).destroy();
  }

  function disconnect(): void {
    if (typeof session !== "object") return;

    closeConnection();
    postReply({ type: "disconnected" });
  }

  function postReply(reply: ConnectionReply): void {
    if (session !== "closed") {
      void panel.webview.postMessage(reply);
    }
  }

  const messages = panel.webview.onDidReceiveMessage((message: unknown) => {
    const request = parseConnectionRequest(message);
    if (!request) return;

    if (!request.valid) {
      if (request.type === "save-and-connect" || request.type === "connect-saved") {
        postReply({ type: "connect-error", text: "Check the connection settings." });
      }
      if (request.type === "save-environment") {
        postReply({ type: "environment-save-error", text: "Choose a color and enter a name of 1 to 32 characters." });
      }
      if (request.type === "update-connection") {
        postReply({ type: "connection-update-error", text: "Check the connection settings." });
      }

      return;
    }

    switch (request.data.type) {
      case "list-saved":
        return showSavedConnections();
      case "list-environments":
        postReply({ type: "environments-loaded", environments: environments.list() });
        break;
      case "save-environment":
        return saveEnvironment(request.data.environment);
      case "save-and-connect":
      case "connect-saved":
        return onConnect(request.data);
      case "update-connection":
        return saveProfileChanges(request.data);
      case "disconnect":
        return disconnect();
      case "list-databases":
      case "list-tables":
      case "preview-table":
      case "edit-record":
        return showTableData(request.data);
      case "copy-json":
        return env.clipboard.writeText(request.data.text).then(
          () => postReply({ type: "json-copied", success: true }),
          () => postReply({ type: "json-copied", success: false }),
        );
    }
  });

  panel.onDidDispose(() => {
    messages.dispose();
    closeConnection();
    session = "closed";
  });

  panel.webview.html = connectionView(panel.webview, styles, scripts, environmentStyles, tableStyles, basecoat);
  return panel;
}
