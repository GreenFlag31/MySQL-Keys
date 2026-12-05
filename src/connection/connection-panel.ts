import type { Connection } from 'mysql2/promise';
import { Uri, ViewColumn, window, type WebviewPanel } from 'vscode';
import type { ConnectionReply, ConnectRequest } from './connection-interfaces';
import { connectionError, connectToMysql } from './connection-mysql';
import { connectionReplySchema, connectionRequestSchema } from './connection-validation';
import { connectionView } from './connection-view';

export function openConnectionPanel(extensionUri: Uri): WebviewPanel {
  const styles = Uri.joinPath(extensionUri, 'src', 'connection');
  const scripts = Uri.joinPath(extensionUri, 'out', 'connection');
  const panel = window.createWebviewPanel('mysqlConnection', 'MySQL Connection', ViewColumn.Active, {
    enableScripts: true,
    localResourceRoots: [styles, scripts],
    retainContextWhenHidden: true,
  });

  let connection: Connection | undefined;
  let connecting = false;
  let closed = false;

  const messages = panel.webview.onDidReceiveMessage((message: unknown) => {
    if (connecting) {
      return;
    }

    const request = connectionRequestSchema.safeParse(message);
    if (!request.success) {
      if (!connection) {
        postReply({ type: 'error', text: 'Check the host, username, and port.' });
      }

      return;
    }

    if (request.data.type === 'connect') {
      return onConnect(request.data);
    }

    closeConnection();
    postReply({ type: 'disconnected' });
  });

  panel.onDidDispose(() => {
    closed = true;
    messages.dispose();
    closeConnection();
  });

  panel.webview.html = connectionView(panel.webview, styles, scripts);
  return panel;

  async function onConnect(request: ConnectRequest): Promise<void> {
    if (connection) {
      return;
    }

    connecting = true;

    try {
      const session = await connectToMysql(request);
      if (closed) {
        // La connexion peut aboutir après la fermeture manuelle de l’onglet.
        session.destroy();
        return;
      }

      connection = session;
      session.on('error', onConnectionLost);
      postReply({ type: 'connected' });
    } catch (error) {
      postReply({ type: 'error', text: connectionError(error) });
    } finally {
      connecting = false;
    }
  }

  function onConnectionLost(): void {
    closeConnection();
    postReply({ type: 'error', text: 'The connection to the server was lost.' });
  }

  function closeConnection(): void {
    const session = connection;
    connection = undefined;
    session?.off('error', onConnectionLost).destroy();
  }

  function postReply(reply: ConnectionReply): void {
    if (!closed) {
      void panel.webview.postMessage(connectionReplySchema.parse(reply));
    }
  }
}
