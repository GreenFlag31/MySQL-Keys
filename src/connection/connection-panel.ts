import type { Connection } from 'mysql2/promise';
import { Uri, ViewColumn, window, type ExtensionContext, type WebviewPanel } from 'vscode';
import type { TablesRequest } from '../tables/tables-interfaces';
import { runTablesRequest } from '../tables/tables-service';
import type { ConnectionReply, StartConnectionRequest, StoredConnection } from './connection-interfaces';
import { connectionError, connectToMysql } from './connection-mysql';
import { listSavedConnections, loadConnection, storeConnection } from './connection-service';
import { parseConnectionReply, parseConnectionRequest } from './connection-validation';
import { connectionView } from './connection-view';

export function openConnectionPanel({ extensionUri, secrets }: ExtensionContext): WebviewPanel {
  const styles = Uri.joinPath(extensionUri, 'src', 'connection');
  const scripts = Uri.joinPath(extensionUri, 'out', 'connection');
  const tableStyles = Uri.joinPath(extensionUri, 'src', 'tables');
  const tableScripts = Uri.joinPath(extensionUri, 'out', 'tables');
  const panel = window.createWebviewPanel('mysqlConnection', 'MySQL Connection', ViewColumn.Active, {
    enableScripts: true,
    localResourceRoots: [styles, scripts, tableStyles, tableScripts],
    retainContextWhenHidden: true,
  });

  let connection: Connection | undefined;
  let connecting = false;
  let closed = false;

  const messages = panel.webview.onDidReceiveMessage((message: unknown) => {
    if (connecting) return;

    const request = parseConnectionRequest(message);
    if (!request) return;

    if (!request.valid) {
      if (request.type === 'save-and-connect' || request.type === 'connect-saved') {
        postReply({ type: 'connect-error', text: 'Check the connection settings.' });
      }

      return;
    }

    switch (request.data.type) {
      case 'list-saved':
        return showSavedConnections();
      case 'save-and-connect':
      case 'connect-saved':
        return onConnect(request.data);
      case 'disconnect':
        closeConnection();
        postReply({ type: 'disconnected' });
        break;
      case 'list-databases':
      case 'list-tables':
      case 'preview-table':
        return showTableData(request.data);
    }
  });

  panel.onDidDispose(() => {
    closed = true;
    messages.dispose();
    closeConnection();
  });

  panel.webview.html = connectionView(panel.webview, styles, scripts, tableStyles);
  return panel;

  async function showSavedConnections(): Promise<void> {
    try {
      const connections = await listSavedConnections(secrets);
      postReply({ type: 'saved-connections', connections });
    } catch {
      postReply({ type: 'saved-connections-error' });
    }
  }

  async function resolveConnection(request: StartConnectionRequest): Promise<StoredConnection | undefined> {
    try {
      if (request.type === 'save-and-connect') {
        const profile = await storeConnection(secrets, request);
        postReply({ type: 'connection-saved', connection: profile });
        return { ...profile, password: request.password };
      }

      const profile = await loadConnection(secrets, request.id);
      if (!profile) {
        postReply({ type: 'connect-error', text: 'This saved connection could not be found.' });
      }
      return profile;
    } catch {
      const text = request.type === 'save-and-connect'
        ? 'Could not save this connection.'
        : 'Could not read the saved connection.';
      postReply({ type: 'connect-error', text });
    }
  }

  async function onConnect(request: StartConnectionRequest): Promise<void> {
    if (connection) return;

    connecting = true;

    try {
      const profile = await resolveConnection(request);
      if (!profile || closed) return;

      const session = await connectToMysql(profile);
      if (closed) {
        // La connexion peut aboutir après la fermeture manuelle de l’onglet.
        session.destroy();
        return;
      }

      connection = session;
      session.on('error', onConnectionLost);
      postReply({ type: 'connected', id: profile.id, label: profile.label, database: profile.database });
    } catch (error) {
      postReply({ type: 'connect-error', text: connectionError(error) });
    } finally {
      connecting = false;
    }
  }

  async function showTableData(request: TablesRequest): Promise<void> {
    const session = connection;
    if (!session) return;

    const reply = await runTablesRequest(session, request);
    if (connection === session) postReply(reply);
  }

  function onConnectionLost(): void {
    closeConnection();
    postReply({ type: 'connection-lost' });
  }

  function closeConnection(): void {
    const session = connection;
    connection = undefined;
    session?.off('error', onConnectionLost).destroy();
  }

  function postReply(reply: ConnectionReply): void {
    if (!closed) {
      void panel.webview.postMessage(parseConnectionReply(reply));
    }
  }
}
