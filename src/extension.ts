import * as vscode from "vscode";
import type { ConnectionProfileAction } from "./connection/connection-interfaces";
import { openConnectionPanel } from "./connection/connection-panel";
import { createConnectionSidebar } from "./connection/connection-sidebar";

export function activate(context: vscode.ExtensionContext): void {
  const panels = new Set<ReturnType<typeof openConnectionPanel>>();
  const sidebar = createConnectionSidebar(context, showConnection, createConnectionTab, manageProfile);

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
  function manageProfile(action: ConnectionProfileAction): void {
    const tabs = [...panels];
    const tab = tabs.find(connection => connection.connectionState === action.id)
      ?? tabs.find(connection => connection.connectionState === undefined)
      ?? createConnectionTab();
    tab.manageProfile(action);
  }

  context.subscriptions.push(
    vscode.commands.registerCommand("mysqlConnection.open", showConnection),
    vscode.commands.registerCommand("mysqlConnection.newTab", () => { createConnectionTab(); }),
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
