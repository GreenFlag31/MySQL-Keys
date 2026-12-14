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
import type { TablesRequest } from "../tables/tables-interfaces";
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
  { extensionUri, secrets, globalState }: ExtensionContext,
  { autoConnectProfileId, onConnectionOpened, onSettingsChanged }: ConnectionPanelOptions,
): WebviewPanel {
  const styles = Uri.joinPath(extensionUri, "src", "connection");
  const scripts = Uri.joinPath(extensionUri, "out", "connection");
  const environmentStyles = Uri.joinPath(extensionUri, "src", "environments");
  const environmentScripts = Uri.joinPath(extensionUri, "out", "environments");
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
        tableStyles,
        tableScripts,
        basecoat,
      ],
      retainContextWhenHidden: true,
    },
  );

  let session: ActiveConnection | "connecting" | undefined;
  let panelDisposed = false;
  const environments = createEnvironmentSettings(globalState);
  const verifySshHost = createSshHostVerifier(secrets, () => panelDisposed);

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

  async function saveEnvironment(environment: Environment): Promise<void> {
    try {
      await environments.save(environment);
      updateConnectionTitle();
      postReply({ type: "environment-saved", environment });
      onSettingsChanged(); // refresh
    } catch {
      postReply({
        type: "environment-save-error",
        text: "Could not save this environment.",
      });
    }
  }

  async function loadConnectionSettings(autoConnectProfileId?: string): Promise<void> {
    // Au premier chargement, la webview est prête à reprendre le focus pour Ctrl+W.
    if (panel.active) panel.reveal(panel.viewColumn);

    const connections = await listSavedConnections(secrets).catch(() => undefined);
    const active = session;
    const activeProfileRemoved =
      connections !== undefined &&
      typeof active === "object" &&
      !connections.some((profile) => profile.id === active.id);

    // Si le profil actif a été supprimé, sa carte ne permettra plus de se déconnecter.
    if (activeProfileRemoved) closeConnection();

    const environmentSettings = environments.reload();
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

  async function saveNewConnection(
    request: SaveAndConnectRequest,
  ): Promise<SavedConnection | undefined> {
    try {
      const profile = await storeConnection(secrets, request);
      postReply({ type: "connection-saved", connection: profile });
      return profile;
    } catch {
      postReply({
        type: "connect-error",
        text: "Could not save this connection.",
      });
    }
  }

  async function onConnect(request: StartConnectionRequest): Promise<void> {
    if (session === "connecting" || panelDisposed) return;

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
      if (!credentials || session !== "connecting") return;

      connection = await connectToMysql(credentials, verifySshHost, onConnectionLost);
      if (session !== "connecting") return;

      // MySQL doit accepter les identifiants et la base avant l’enregistrement du profil.
      const profile = "type" in credentials ? await saveNewConnection(credentials) : credentials;
      if (!profile || session !== "connecting") return;
      if (lost) {
        postReply({
          type: "connect-error",
          text: "The connection to the server was lost.",
        });
        return;
      }

      const { mysql, close } = connection;
      const { id, label, database, environment } = profile;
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
      postReply({ type: "connected", id, database, environment });
      onConnectionOpened(id);
    } catch (error) {
      postReply({ type: "connect-error", text: connectionError(error) });
    } finally {
      // Ferme la connexion si le profil n’a pas pu être enregistré ou si l’onglet a été fermé.
      connection?.close();
      if (session === "connecting") session = undefined;
    }
  }

  /**
   * Mettre à jour un profil déconnecte l'utilisateur, réactualisation
   */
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

      // Si Local est connecté, enregistrer les changements de Staging laisse Local connecté.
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
      postReply({ type: "connection-deleted", id });
      onSettingsChanged();
    } catch {
      postReply({
        type: "connection-delete-error",
        text: "Could not delete this connection.",
      });
    }
  }

  async function showTableData(request: TablesRequest): Promise<void> {
    const active = session;
    if (typeof active !== "object") return;

    if (request.type === "list-tables") {
      // Une même connexion peut parcourir plusieurs bases, par exemple acme puis globex.
      active.selectedDatabase = request.database;
      updateConnectionTitle();
    }

    const reply = await active.tables(request);
    // Ignorer la réponse si la session a changé pendant la requête.
    if (session === active) postReply(reply);
  }

  function closeConnection(): void {
    const active = session;
    session = undefined;
    if (typeof active !== "object") return;

    active.close();
    if (!panelDisposed) panel.title = DEFAULT_PANEL_TITLE;
  }

  function disconnect(): void {
    if (typeof session !== "object") return;

    closeConnection();
    postReply({ type: "disconnected" });
  }

  function postReply(reply: ConnectionReply): void {
    if (!panelDisposed) {
      void panel.webview.postMessage(reply);
    }
  }

  const messages = panel.webview.onDidReceiveMessage((message: unknown) => {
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

      return;
    }

    switch (request.data.type) {
      case "open-new-tab":
        return commands.executeCommand("mysqlConnection.newTab");
      case "choose-private-key":
        return choosePrivateKey(request.data.form);
      case "load-connection-settings":
        // Le rechargement du contenu de la webview peut laisser la session MySQL en cours.
        if (!request.data.initialWebviewLoad || session) return loadConnectionSettings();
        return loadConnectionSettings(autoConnectProfileId);
      case "save-environment":
        return saveEnvironment(request.data.environment);
      case "save-and-connect":
      case "connect-saved":
        return onConnect(request.data);
      case "update-connection":
        return saveProfileChanges(request.data);
      case "delete-connection":
        return deleteSavedConnection(request.data.id);
      case "disconnect":
        return disconnect();
      case "list-databases":
      case "list-tables":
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

  panel.webview.html = connectionView(
    panel.webview,
    styles,
    scripts,
    environmentStyles,
    tableStyles,
    basecoat,
  );
  return panel;
}
