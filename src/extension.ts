import * as vscode from "vscode";
import { openConnectionPanel } from "./connection/connection-panel";

export function activate(context: vscode.ExtensionContext): void {
  const panels = new Set<vscode.WebviewPanel>();

  function openNewTab(): void {
    const panel = openConnectionPanel(context, openNewTab);
    panels.add(panel);
    panel.onDidDispose(() => { panels.delete(panel); });
  }

  function showConnection(): void {
    const panel = [...panels].find(panel => panel.active) ?? panels.values().next().value;
    if (panel) panel.reveal();
    else openNewTab();
  }

  context.subscriptions.push(
    vscode.commands.registerCommand("mysqlConnection.open", showConnection),
    vscode.commands.registerCommand("mysqlConnection.newTab", openNewTab),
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
