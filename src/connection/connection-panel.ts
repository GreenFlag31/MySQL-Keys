import { env, Uri, ViewColumn, window, type ExtensionContext, type WebviewPanel } from "vscode";
import type { TablesRequest } from "../tables/tables-interfaces";
import { createTablesSession } from "../tables/tables-service";
import type {
  ActiveConnection,
  ConnectionReply,
  StartConnectionRequest,
  StoredConnection,
} from "./connection-interfaces";
import { connectionError, connectToMysql } from "./connection-mysql";
import { listSavedConnections, loadConnection, storeConnection } from "./connection-service";
import { parseConnectionRequest } from "./connection-validation";
import { connectionView } from "./connection-view";

export function openConnectionPanel({ extensionUri, secrets }: ExtensionContext): WebviewPanel {
  const styles = Uri.joinPath(extensionUri, "src", "connection");
  const scripts = Uri.joinPath(extensionUri, "out", "connection");
  const tableStyles = Uri.joinPath(extensionUri, "src", "tables");
  const tableScripts = Uri.joinPath(extensionUri, "out", "tables");
  const basecoat = Uri.joinPath(extensionUri, "node_modules", "basecoat-css", "dist");
  const panel = window.createWebviewPanel(
    "mysqlConnection",
    "MySQL Connection",
    ViewColumn.Active,
    {
      enableScripts: true,
      localResourceRoots: [styles, scripts, tableStyles, tableScripts, basecoat],
      retainContextWhenHidden: true,
    },
  );

  let session: ActiveConnection | "connecting" | "closed" | undefined;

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
    if (session) return;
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

      session = { mysql, tables: createTablesSession(mysql) };
      mysql.on("error", onConnectionLost);
      postReply({
        type: "connected",
        id: profile.id,
        label: profile.label,
        database: profile.database,
      });
    } catch (error) {
      postReply({ type: "connect-error", text: connectionError(error) });
    } finally {
      if (session === "connecting") session = undefined;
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

      return;
    }

    switch (request.data.type) {
      case "list-saved":
        return showSavedConnections();
      case "save-and-connect":
      case "connect-saved":
        return onConnect(request.data);
      case "disconnect":
        if (typeof session !== "object") return;
        closeConnection();
        postReply({ type: "disconnected" });
        break;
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

  panel.webview.html = connectionView(panel.webview, styles, scripts, tableStyles, basecoat);
  return panel;
}
