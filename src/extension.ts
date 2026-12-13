import * as vscode from "vscode";
import { openConnectionPanel } from "./connection/connection-panel";
import { createConnectionSidebar } from "./connection/connection-sidebar";

export function activate(context: vscode.ExtensionContext): void {
  const panels = new Set<vscode.WebviewPanel>();
  const sidebar = createConnectionSidebar(context, showConnection, createConnectionTab);

  function createConnectionTab(autoConnectProfileId?: string): void {
    const panel = openConnectionPanel(context, {
      autoConnectProfileId,
      onConnectionOpened: sidebar.recordConnection,
      onSettingsChanged: sidebar.refresh,
    });
    panels.add(panel);
    panel.onDidDispose(() => { panels.delete(panel); });
  }

  function showConnection(): void {
    const activePanel = [...panels].find(panel => panel.active);
    const panelToShow = activePanel ?? panels.values().next().value;
    if (panelToShow) panelToShow.reveal();
    else createConnectionTab();
  }

  context.subscriptions.push(
    vscode.commands.registerCommand("mysqlConnection.open", showConnection),
    vscode.commands.registerCommand("mysqlConnection.newTab", () => createConnectionTab()),
    vscode.window.registerWebviewViewProvider("mysqlConnection.connections", sidebar),
    {
      dispose() {
        for (const panel of panels) panel.dispose();
      },
    },
  );

  if (context.extensionMode === vscode.ExtensionMode.Development) {
    showConnection();
  }
}
