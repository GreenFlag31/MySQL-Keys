import { Uri, ViewColumn, window } from "vscode";
import type { ActiveConnection } from "../connection/connection-interfaces";
import type { DatabaseFavoriteSaved } from "../tables/tables-interfaces";
import type { ErDiagramReply } from "./er-diagram-interfaces";
import { erDiagramRequestSchema } from "./er-diagram-validation";
import { erDiagramView } from "./er-diagram-view";

/**
 * Use the same MySQL connection as the Tables screen. The diagram has its own database picker.
 */
export function openErDiagramPanel(
  extensionUri: Uri,
  {
    title,
    database,
    handleTablesRequest,
    loadFavorites,
  }: {
    title: string;
    database: string;
    handleTablesRequest: ActiveConnection["handleTablesRequest"];
    loadFavorites: () => string[];
  },
) {
  const styles = Uri.joinPath(extensionUri, "src");
  const scripts = Uri.joinPath(extensionUri, "out");
  const basecoat = Uri.joinPath(extensionUri, "node_modules", "basecoat-css", "dist");
  const panel = window.createWebviewPanel(
    "mysqlErDiagram",
    panelTitle(database),
    ViewColumn.Active,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [
        Uri.joinPath(styles, "er-diagram"),
        Uri.joinPath(styles, "connection"),
        Uri.joinPath(styles, "results"),
        Uri.joinPath(styles, "tables"),
        Uri.joinPath(scripts, "er-diagram"),
        Uri.joinPath(scripts, "results"),
        Uri.joinPath(scripts, "tables"),
        basecoat,
      ],
    },
  );
  let ready = false;
  let disposed = false;

  function panelTitle(selectedDatabase: string): string {
    return ["ER diagram", selectedDatabase, title].filter(Boolean).join(" · ");
  }

  function post(reply: ErDiagramReply): void {
    if (!disposed) void panel.webview.postMessage(reply);
  }

  function showDatabase(): void {
    post({ type: "er-diagram-opened", database, favoriteDatabases: loadFavorites() });
  }

  const messages = panel.webview.onDidReceiveMessage(async (message: unknown) => {
    const parsed = erDiagramRequestSchema.safeParse(message);
    if (!parsed.success) return;

    const request = parsed.data;
    if (request.type === "initialize-er-diagram") {
      ready = true;
      if (panel.active) panel.reveal(panel.viewColumn);
      return showDatabase();
    }
    if (request.type === "load-er-diagram") {
      database = request.database;
      panel.title = panelTitle(database);
    }

    const reply = await handleTablesRequest(request);
    if (disposed) return;

    if (reply.type === "databases-loaded") {
      if (!reply.databases.includes(database)) {
        database = "";
        panel.title = panelTitle(database);
      }
      post({ ...reply, panelActive: panel.active && panel.visible });
      return;
    }
    if (reply.type === "er-diagram-loaded" || reply.type === "tables-error") {
      post(reply);
    }
  });

  // 2 panels aside : one can be visible, but not active
  const viewState = panel.onDidChangeViewState(({ webviewPanel }) => {
    if (ready && webviewPanel.active && webviewPanel.visible) post({ type: "focus-database" });
  });

  panel.onDidDispose(() => {
    disposed = true;
    viewState.dispose();
    messages.dispose();
  });
  panel.webview.html = erDiagramView(panel.webview, styles, scripts, basecoat);

  return {
    panel,
    postFavorite: (reply: DatabaseFavoriteSaved) => post(reply),
    reveal(selectedDatabase: string) {
      database = selectedDatabase;
      panel.title = panelTitle(database);
      panel.reveal();
      if (ready) showDatabase();
    },
  };
}
