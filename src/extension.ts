import * as vscode from "vscode";
import type { ConnectionProfileAction } from "./connection/connection-interfaces";
import { openConnectionPanel } from "./connection/connection-panel";
import { createConnectionSidebar } from "./connection/connection-sidebar";
import { recentConnectionMenuContextSchema } from "./connection/connection-sidebar-validation";

export function activate(context: vscode.ExtensionContext): void {
  const panels = new Set<ReturnType<typeof openConnectionPanel>>();
  const sidebar = createConnectionSidebar(context, showConnection, createConnectionTab);

  function createConnectionTab(autoConnectProfileId?: string) {
    const connection = openConnectionPanel(context, {
      autoConnectProfileId,
      onConnectionOpened: sidebar.recordConnection,
      onSettingsChanged: sidebar.refresh,
    });
    panels.add(connection);
    connection.panel.onDidDispose(() => { panels.delete(connection); });
    return connection;
  }

  function showConnection(): void {
    const activePanel = [...panels].find(({ panel }) => panel.active);
    const panelToShow = activePanel ?? panels.values().next().value;
    if (panelToShow) panelToShow.panel.reveal();
    else createConnectionTab();
  }

  /**
   * Prefer the tab connected to this profile so editing or deleting it can close that session.
   * Reuse an idle tab if the profile is disconnected.
   */
  function manageProfile(type: ConnectionProfileAction["type"], id: string): void {
    const tabs = [...panels];
    const tab = tabs.find(connection => connection.connectionState === id)
      ?? tabs.find(connection => connection.connectionState === undefined)
      ?? createConnectionTab();
    tab.manageProfile({ type, id });
  }

  function registerRecentConnectionCommand(command: string, run: (id: string) => void): vscode.Disposable {
    return vscode.commands.registerCommand(command, (menuContext: unknown) => {
      const request = recentConnectionMenuContextSchema.safeParse(menuContext);
      if (request.success) run(request.data.connectionId);
    });
  }

  context.subscriptions.push(
    vscode.commands.registerCommand("mysqlConnection.open", showConnection),
    vscode.commands.registerCommand("mysqlConnection.newTab", () => { createConnectionTab(); }),
    registerRecentConnectionCommand("mysqlConnection.connectRecent", id => createConnectionTab(id)),
    registerRecentConnectionCommand("mysqlConnection.editRecent", id => manageProfile("edit", id)),
    registerRecentConnectionCommand("mysqlConnection.deleteRecent", id => manageProfile("delete", id)),
    vscode.window.registerWebviewViewProvider("mysqlConnection.connections", sidebar),
    {
      dispose() {
        for (const { panel } of panels) panel.dispose();
      },
    },
  );

  if (context.extensionMode === vscode.ExtensionMode.Development) {
    showConnection();
  }
}
