import * as vscode from 'vscode';
import { openConnectionPanel } from './connection/connection-panel';

export function activate(context: vscode.ExtensionContext): void {
  let connectionPanel: vscode.WebviewPanel | undefined;

  const showConnection = () => {
    if (connectionPanel) {
      connectionPanel.reveal();
      return;
    }

    connectionPanel = openConnectionPanel(context.extensionUri);
    connectionPanel.onDidDispose(() => {
      connectionPanel = undefined;
    });
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('mysqlConnection.open', showConnection),
    { dispose: () => connectionPanel?.dispose() },
  );

  if (context.extensionMode === vscode.ExtensionMode.Development) {
    showConnection();
  }
}
