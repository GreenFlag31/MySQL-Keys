import { commands, env, Uri, ViewColumn, window, type ExtensionContext } from "vscode";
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
  ConnectionProfileAction,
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
) {
  const styles = Uri.joinPath(extensionUri, "src", "connection");
  const scripts = Uri.joinPath(extensionUri, "out", "connection");
  const environmentStyles = Uri.joinPath(extensionUri, "src", "environments");
  const environmentScripts = Uri.joinPath(extensionUri, "out", "environments");
  const importStyles = Uri.joinPath(extensionUri, "src", "import");
  const importScripts = Uri.joinPath(extensionUri, "out", "import");
  const resultsStyles = Uri.joinPath(extensionUri, "src", "results");
  const resultsScripts = Uri.joinPath(extensionUri, "out", "results");
  const actionMenuStyles = Uri.joinPath(extensionUri, "src", "action-menu");
  const actionMenuScripts = Uri.joinPath(extensionUri, "out", "action-menu");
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
        actionMenuStyles,
        actionMenuScripts,
        tableStyles,
        tableScripts,
        basecoat,
      ],
      retainContextWhenHidden: true,
    },
  );

  const webview = panel.webview;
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
    if (file) void webview.postMessage({ type: "private-key-selected", form, path: file.fsPath });
  }

  function updateConnectionTitle(): void {
    if (typeof session !== "object") return;

    const { label, environment, selectedDatabase } = session;
    const title = [label, environments.get(environment).name, selectedDatabase]
      .filter(Boolean)
      .join(" · ");
    if (panel.title === title) return;

    panel.title = title;
    void webview.postMessage({ type: "connection-target-changed", title });
  }

  /**
   * Save the environment, performs a title update and refresh side bar connections.
   * @param environment DEV, PROD, ACC env.
   */
  async function saveEnvironment(environment: Environment): Promise<void> {
    try {
      await environments.save(environment);
      updateConnectionTitle();
      void webview.postMessage({ type: "environment-saved", environment });
      onSettingsChanged();
    } catch {
      void webview.postMessage({
        type: "environment-save-error",
        text: "Could not save this environment.",
      });
    }
  }

  /**
   * Hold a sidebar action until the webview receives its first settings reply.
   */
  let initialSettings: { profileAction?: ConnectionProfileAction } | undefined = {};

  /**
   * Reload the saved connections and environments. Give the webview focus so Ctrl+W works.
   * Close the connection if its profile was deleted.
   */
  async function loadConnectionSettings({
    autoConnect = false,
    profileAction,
  }: { autoConnect?: boolean; profileAction?: ConnectionProfileAction } = {}): Promise<void> {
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

    const action = profileAction ?? initialSettings?.profileAction;
    initialSettings = undefined;
    void webview.postMessage({
      type: "connection-settings-loaded",
      connections,
      environments: environmentSettings,
      activeProfileRemoved,
      autoConnectProfileId: autoConnect && !action ? autoConnectProfileId : undefined,
      profileAction: action,
    });
  }

  async function readSavedConnection(id: string): Promise<StoredConnection | undefined> {
    try {
      const profile = await loadConnection(secrets, id);
      if (!profile) {
        void webview.postMessage({
          type: "connect-error",
          text: "This saved connection could not be found.",
        });
      }
      return profile;
    } catch {
      void webview.postMessage({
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
      void webview.postMessage({ type: "connection-saved", connection: profile });
      return profile;
    } catch {
      void webview.postMessage({
        type: "connect-error",
        text: "Could not save this connection.",
      });
    }
  }

  /**
   * Connect to MySQL before saving a new profile.
   * If saving fails or the tab closes during setup, close the connection too.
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
      void webview.postMessage({ type: "connection-lost" });
    }

    try {
      const credentials =
        request.type === "save-and-connect" ? request : await readSavedConnection(request.id);
      if (!credentials) return;

      connection = await connectToMysql(credentials, verifySshHost, onConnectionLost);

      const profile = "type" in credentials ? await saveNewConnection(credentials) : credentials;
      if (!profile) return;
      if (lost) {
        void webview.postMessage({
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
        handleTablesRequest: createTablesSession(
          mysql,
          () => environments.get(environment).readOnly,
        ),
      };
      connection = undefined;
      updateConnectionTitle();
      const favoriteDatabases = databaseFavorites.load(id);
      void webview.postMessage({ type: "connected", id, database, environment, favoriteDatabases });
    } catch (error) {
      void webview.postMessage({ type: "connect-error", text: connectionError(error) });
    } finally {
      connection?.close();
      if (session === "connecting") session = undefined;
    }
  }

  /**
   * Disconnect only if the edited profile is the one in use.
   */
  async function saveProfileChanges(request: UpdateConnectionRequest): Promise<void> {
    try {
      const profile = await updateConnection(secrets, request);
      if (!profile) {
        void webview.postMessage({
          type: "connection-update-error",
          text: "This saved connection could not be found.",
        });
        return;
      }

      if (typeof session === "object" && session.id === profile.id) {
        disconnect();
      }

      void webview.postMessage({ type: "connection-updated", connection: profile });
      onSettingsChanged();
    } catch {
      void webview.postMessage({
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
      void webview.postMessage({ type: "connection-deleted", id });
      onSettingsChanged();
    } catch {
      void webview.postMessage({
        type: "connection-delete-error",
        text: "Could not delete this connection.",
      });
    }
  }

  /**
   * Update the favorites in Tables and the ER diagram if the same connection is still open.
   */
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
        void webview.postMessage(reply);
        diagram?.postFavorite(reply);
      }
    } catch {
      void window.showErrorMessage("Could not save this database favorite.");
    }
  }

  /**
   * Use the selected database in the tab title as the user browses tables.
   */
  async function showTableData(request: TablesRequest): Promise<void> {
    const active = session;
    if (typeof active !== "object") return;

    if (request.type === "list-tables") {
      active.selectedDatabase = request.database;
      updateConnectionTitle();
    }

    void webview.postMessage(await active.handleTablesRequest(request));
  }

  function showErDiagram(database = ""): void {
    const active = session;
    if (typeof active !== "object") return;
    if (diagram) return diagram.reveal(database);

    diagram = openErDiagramPanel(extensionUri, {
      title: [active.label, environments.get(active.environment).name].join(" · "),
      database,
      handleTablesRequest: active.handleTablesRequest,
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
    void webview.postMessage({ type: "disconnected" });
  }

  const messages = webview.onDidReceiveMessage((message: unknown) => {
    const request = parseConnectionPanelRequest(message);
    if (!request) return;

    if (!request.valid) {
      if (request.type === "save-and-connect" || request.type === "connect-saved") {
        void webview.postMessage({
          type: "connect-error",
          text: "Check the connection settings.",
        });
      }
      if (request.type === "save-environment") {
        void webview.postMessage({
          type: "environment-save-error",
          text: "Choose a color and enter a name of 1 to 32 characters.",
        });
      }
      if (request.type === "update-connection") {
        void webview.postMessage({
          type: "connection-update-error",
          text: "Check the connection settings.",
        });
      }
      if (request.type === "delete-connection") {
        void webview.postMessage({
          type: "connection-delete-error",
          text: "This saved connection could not be found.",
        });
      }
      if (request.type === "preview-connection-import" || request.type === "import-connections") {
        void webview.postMessage({
          type: "connection-import-error",
          text: "Invalid connection import request.",
        });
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
        return loadConnectionSettings({ autoConnect: request.data.initialWebviewLoad && !session });
      case "save-environment":
        return saveEnvironment(request.data.environment);
      case "preview-connection-import":
        return connectionImport.preview(environments.get).then(
          (reply) => void webview.postMessage(reply),
          () => {
            void webview.postMessage({
              type: "connection-import-error",
              text: "Could not read the MySQL extension’s saved connections.",
            });
          },
        );
      case "import-connections":
        return connectionImport.save(request.data.ids).then((reply) => {
          void webview.postMessage(reply);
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
          () => void webview.postMessage({ type: "json-copied", success: true }),
          () => void webview.postMessage({ type: "json-copied", success: false }),
        );
    }
  });

  const viewState = panel.onDidChangeViewState(({ webviewPanel }) => {
    if (!webviewPanel.active || !webviewPanel.visible) return;

    void webview.postMessage({ type: "restore-focus" });
  });

  panel.onDidDispose(() => {
    panelDisposed = true;
    viewState.dispose();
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
    actionMenuStyles,
    basecoat,
  );
  return {
    panel,
    get connectionState() {
      return typeof session === "object" ? session.id : session;
    },
    /**
     * Wait for the first settings request so a newly opened webview can receive the action.
     */
    manageProfile(action: ConnectionProfileAction): void {
      panel.reveal(panel.viewColumn);
      if (initialSettings) {
        initialSettings.profileAction = action;
        return;
      }

      void loadConnectionSettings({ profileAction: action });
    },
  };
}
