import {
  commands,
  env,
  Uri,
  ViewColumn,
  window,
  type ExtensionContext,
  type WebviewPanel,
} from "vscode";
import type { Environment } from "../environments/environment-interfaces";
import { createEnvironmentSettings } from "../environments/environment-settings";
import { openErDiagramPanel } from "../er-diagram/er-diagram-panel";
import { createConnectionImport } from "../import/connection-import-service";
import { createDatabaseFavorites } from "../tables/tables-database-favorites";
import type { SetDatabaseFavoriteRequest, TablesRequest } from "../tables/tables-interfaces";
import { createTablesSession } from "../tables/tables-service";
import { connectionError } from "./connection-errors";
import type {
  ActiveConnection,
  ConnectionPanelOptions,
  ConnectionReply,
  MysqlSession,
  SaveAndConnectRequest,
  SavedConnection,
  StartConnectionRequest,
  StoredConnection,
  UpdateConnectionRequest,
} from "./connection-interfaces";
import { connectToMysql } from "./connection-mysql";
import { parseConnectionPanelRequest } from "./connection-panel-validation";
import {
  listSavedConnections,
  loadConnection,
  PROFILE_KEY_PREFIX,
  storeConnection,
  updateConnection,
} from "./connection-service";
import { createSshHostVerifier } from "./connection-ssh";
import { connectionView } from "./connection-view";

const DEFAULT_PANEL_TITLE = "MySQL Connection";

export function openConnectionPanel(
  { extensionUri, secrets, globalState, globalStorageUri }: ExtensionContext,
  { autoConnectProfileId, onConnectionOpened, onSettingsChanged }: ConnectionPanelOptions,
): WebviewPanel {
  const styles = Uri.joinPath(extensionUri, "src", "connection");
  const scripts = Uri.joinPath(extensionUri, "out", "connection");
  const environmentStyles = Uri.joinPath(extensionUri, "src", "environments");
  const environmentScripts = Uri.joinPath(extensionUri, "out", "environments");
  const importStyles = Uri.joinPath(extensionUri, "src", "import");
  const importScripts = Uri.joinPath(extensionUri, "out", "import");
  const resultsStyles = Uri.joinPath(extensionUri, "src", "results");
  const resultsScripts = Uri.joinPath(extensionUri, "out", "results");
  const tableStyles = Uri.joinPath(extensionUri, "src", "tables");
  const tableScripts = Uri.joinPath(extensionUri, "out", "tables");
  const basecoat = Uri.joinPath(extensionUri, "node_modules", "basecoat-css", "dist");
  const panel = window.createWebviewPanel(
    "mysqlConnection",
    DEFAULT_PANEL_TITLE,
    ViewColumn.Active,
    {
      enableScripts: true,
      localResourceRoots: [
        styles,
        scripts,
        environmentStyles,
        environmentScripts,
        importStyles,
        importScripts,
        resultsStyles,
        resultsScripts,
        tableStyles,
        tableScripts,
        basecoat,
      ],
      retainContextWhenHidden: true,
    },
  );

  const { webview } = panel;
  let session: ActiveConnection | "connecting" | undefined;
  let diagram: ReturnType<typeof openErDiagramPanel> | undefined;
  let panelDisposed = false;
  const environments = createEnvironmentSettings(globalState);
  const databaseFavorites = createDatabaseFavorites(globalState);
  const verifySshHost = createSshHostVerifier(secrets);
  const connectionImport = createConnectionImport(secrets, globalStorageUri.fsPath);

  async function choosePrivateKey(form: "new" | "edit"): Promise<void> {
    const [file] =
      (await window.showOpenDialog({
        canSelectFiles: true,
        canSelectFolders: false,
        canSelectMany: false,
        openLabel: "Select private key",
      })) ?? [];
    if (file) postReply({ type: "private-key-selected", form, path: file.fsPath });
  }

  function updateConnectionTitle(): void {
    if (typeof session !== "object") return;

    const { label, environment, selectedDatabase } = session;
    const title = [label, environments.get(environment).name, selectedDatabase]
      .filter(Boolean)
      .join(" · ");
    if (panel.title === title) return;

    panel.title = title;
    postReply({ type: "connection-target-changed", title });
  }

  /**
   * Save the environment, performs a title update and refresh side bar connections.
   * @param environment DEV, PROD, ACC env.
   */
  async function saveEnvironment(environment: Environment): Promise<void> {
    try {
      await environments.save(environment);
      updateConnectionTitle();
      postReply({ type: "environment-saved", environment });
      onSettingsChanged();
    } catch {
      postReply({
        type: "environment-save-error",
        text: "Could not save this environment.",
      });
    }
  }

  /**
   * Restores focus to the active webview so Ctrl+W works after loading.
   * Closes the connection if its profile was removed and its Disconnect button is gone.
   * Auto-connect is offered on the first load without a session, since a webview reload can leave MySQL connected.
   */
  async function loadConnectionSettings(autoConnectProfileId?: string): Promise<void> {
    if (panel.active) panel.reveal(panel.viewColumn);

    const connections = await listSavedConnections(secrets).catch(() => undefined);
    const active = session;
    const activeProfileRemoved =
      connections !== undefined &&
      typeof active === "object" &&
      !connections.some((profile) => profile.id === active.id);

    if (activeProfileRemoved) closeConnection();

    const environmentSettings = environments.list();
    updateConnectionTitle();

    postReply({
      type: "connection-settings-loaded",
      connections,
      environments: environmentSettings,
      activeProfileRemoved,
      autoConnectProfileId,
    });
  }

  async function readSavedConnection(id: string): Promise<StoredConnection | undefined> {
    try {
      const profile = await loadConnection(secrets, id);
      if (!profile) {
        postReply({
          type: "connect-error",
          text: "This saved connection could not be found.",
        });
      }
      return profile;
    } catch {
      postReply({
        type: "connect-error",
        text: "Could not read the saved connection.",
      });
    }
  }

  async function saveNewConnection({
    type: _type,
    ...details
  }: SaveAndConnectRequest): Promise<SavedConnection | undefined> {
    try {
      const profile = await storeConnection(secrets, details);
      postReply({ type: "connection-saved", connection: profile });
      return profile;
    } catch {
      postReply({
        type: "connect-error",
        text: "Could not save this connection.",
      });
    }
  }

  /**
   * Saves a new profile once MySQL accepts its credentials and database.
   * Closes the connection if saving fails or the tab closes before the session takes ownership.
   */
  async function onConnect(request: StartConnectionRequest): Promise<void> {
    if (session === "connecting") return;

    disconnect();
    session = "connecting";
    let connection: MysqlSession | undefined;
    let lost = false;

    function onConnectionLost(): void {
      lost = true;
      if (typeof session !== "object") return;

      closeConnection();
      postReply({ type: "connection-lost" });
    }

    try {
      const credentials =
        request.type === "save-and-connect" ? request : await readSavedConnection(request.id);
      if (!credentials) return;

      connection = await connectToMysql(credentials, verifySshHost, onConnectionLost);

      const profile = "type" in credentials ? await saveNewConnection(credentials) : credentials;
      if (!profile) return;
      if (lost) {
        postReply({
          type: "connect-error",
          text: "The connection to the server was lost.",
        });
        return;
      }

      const { id, label, database, environment } = profile;
      onConnectionOpened(id);
      if (panelDisposed) return;

      const { mysql, close } = connection;
      session = {
        id,
        label,
        selectedDatabase: database,
        environment,
        close,
        tables: createTablesSession(mysql, () => environments.get(environment).readOnly),
      };
      connection = undefined;
      updateConnectionTitle();
      const favoriteDatabases = databaseFavorites.load(id);
      postReply({ type: "connected", id, database, environment, favoriteDatabases });
    } catch (error) {
      postReply({ type: "connect-error", text: connectionError(error) });
    } finally {
      connection?.close();
      if (session === "connecting") session = undefined;
    }
  }

  /** Disconnects the active session only when its own profile changes. */
  async function saveProfileChanges(request: UpdateConnectionRequest): Promise<void> {
    try {
      const profile = await updateConnection(secrets, request);
      if (!profile) {
        postReply({
          type: "connection-update-error",
          text: "This saved connection could not be found.",
        });
        return;
      }

      if (typeof session === "object" && session.id === profile.id) {
        disconnect();
      }

      postReply({ type: "connection-updated", connection: profile });
      onSettingsChanged();
    } catch {
      postReply({
        type: "connection-update-error",
        text: "Could not update this connection.",
      });
    }
  }

  async function deleteSavedConnection(id: string): Promise<void> {
    try {
      await secrets.delete(PROFILE_KEY_PREFIX + id);
      if (typeof session === "object" && session.id === id) closeConnection();
      void databaseFavorites.clear(id).catch(() => undefined);
      postReply({ type: "connection-deleted", id });
      onSettingsChanged();
    } catch {
      postReply({
        type: "connection-delete-error",
        text: "Could not delete this connection.",
      });
    }
  }

  /** Sends the favorite update to both views if the originating session is still active. */
  async function saveDatabaseFavorite({
    database,
    favorite,
  }: SetDatabaseFavoriteRequest): Promise<void> {
    const active = session;
    if (typeof active !== "object") return;

    try {
      await databaseFavorites.save(active.id, database, favorite);
      if (session === active) {
        const reply = { type: "database-favorite-saved", database, favorite } as const;
        postReply(reply);
        diagram?.postFavorite(reply);
      }
    } catch {
      void window.showErrorMessage("Could not save this database favorite.");
    }
  }

  /** Updates the tab title when browsing another database over the same connection. */
  async function showTableData(request: TablesRequest): Promise<void> {
    const active = session;
    if (typeof active !== "object") return;

    if (request.type === "list-tables") {
      active.selectedDatabase = request.database;
      updateConnectionTitle();
    }

    postReply(await active.tables(request));
  }

  function showErDiagram(database = ""): void {
    const active = session;
    if (typeof active !== "object") return;
    if (diagram) return diagram.reveal(database);

    diagram = openErDiagramPanel(extensionUri, {
      title: [active.label, environments.get(active.environment).name].join(" · "),
      database,
      tables: active.tables,
      loadFavorites: () => databaseFavorites.load(active.id),
    });
    diagram.panel.onDidDispose(() => {
      diagram = undefined;
    });
  }

  function closeConnection(): void {
    const active = session;
    session = undefined;
    if (typeof active !== "object") return;

    diagram?.panel.dispose();
    active.close();
    if (!panelDisposed) panel.title = DEFAULT_PANEL_TITLE;
  }

  function disconnect(): void {
    if (typeof session !== "object") return;

    closeConnection();
    postReply({ type: "disconnected" });
  }

  function postReply(reply: ConnectionReply): void {
    void webview.postMessage(reply);
  }

  const messages = webview.onDidReceiveMessage((message: unknown) => {
    const request = parseConnectionPanelRequest(message);
    if (!request) return;

    if (!request.valid) {
      if (request.type === "save-and-connect" || request.type === "connect-saved") {
        postReply({
          type: "connect-error",
          text: "Check the connection settings.",
        });
      }
      if (request.type === "save-environment") {
        postReply({
          type: "environment-save-error",
          text: "Choose a color and enter a name of 1 to 32 characters.",
        });
      }
      if (request.type === "update-connection") {
        postReply({
          type: "connection-update-error",
          text: "Check the connection settings.",
        });
      }
      if (request.type === "delete-connection") {
        postReply({
          type: "connection-delete-error",
          text: "This saved connection could not be found.",
        });
      }
      if (request.type === "preview-connection-import" || request.type === "import-connections") {
        postReply({ type: "connection-import-error", text: "Invalid connection import request." });
      }

      return;
    }

    switch (request.data.type) {
      case "open-new-tab":
        return commands.executeCommand("mysqlConnection.newTab");
      case "open-er-diagram":
        return showErDiagram(request.data.database);
      case "choose-private-key":
        return choosePrivateKey(request.data.form);
      case "load-connection-settings":
        if (!request.data.initialWebviewLoad || session) return loadConnectionSettings();
        return loadConnectionSettings(autoConnectProfileId);
      case "save-environment":
        return saveEnvironment(request.data.environment);
      case "preview-connection-import":
        return connectionImport.preview(environments.get).then(postReply, () => {
          postReply({
            type: "connection-import-error",
            text: "Could not read the MySQL extension’s saved connections.",
          });
        });
      case "import-connections":
        return connectionImport.save(request.data.ids).then((reply) => {
          postReply(reply);
          if (reply.connections.length) onSettingsChanged();
        });
      case "save-and-connect":
      case "connect-saved":
        return onConnect(request.data);
      case "update-connection":
        return saveProfileChanges(request.data);
      case "delete-connection":
        return deleteSavedConnection(request.data.id);
      case "disconnect":
        return disconnect();
      case "set-database-favorite":
        return saveDatabaseFavorite(request.data);
      case "list-databases":
      case "list-tables":
      case "load-er-diagram":
      case "create-database":
      case "create-table":
      case "table-metadata":
      case "delete-table":
      case "preview-table":
      case "edit-record":
      case "insert-record":
      case "delete-records":
        return showTableData(request.data);
      case "copy-json":
        return env.clipboard.writeText(request.data.text).then(
          () => postReply({ type: "json-copied", success: true }),
          () => postReply({ type: "json-copied", success: false }),
        );
    }
  });

  panel.onDidDispose(() => {
    panelDisposed = true;
    messages.dispose();
    closeConnection();
  });

  webview.html = connectionView(
    webview,
    styles,
    scripts,
    environmentStyles,
    importStyles,
    resultsStyles,
    tableStyles,
    basecoat,
  );
  return panel;
}
