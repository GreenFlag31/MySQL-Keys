import { Uri, type ExtensionContext, type WebviewView } from 'vscode';
import type { ConnectionSidebarReply } from './connection-interfaces';
import { loadSidebarConnections, rememberRecentConnection } from './connection-sidebar-service';
import { connectionSidebarRequestSchema } from './connection-sidebar-validation';
import { connectionSidebarView } from './connection-sidebar-view';

export function createConnectionSidebar(
  { extensionUri, globalState, secrets }: ExtensionContext,
  openConnection: () => void,
  openSavedConnection: (id: string) => void,
) {
  const styles = Uri.joinPath(extensionUri, 'src', 'connection');
  const environmentStyles = Uri.joinPath(extensionUri, 'src', 'environments');
  const scripts = Uri.joinPath(extensionUri, 'out', 'connection');
  let currentView: WebviewView | undefined;

  function refresh(): void {
    if (!currentView?.visible) return;

    void loadSidebarConnections(globalState, secrets)
      .then(connections => ({ connections }))
      .catch((): ConnectionSidebarReply => ({ error: true }))
      .then(reply => {
        if (currentView?.visible) {
          void currentView.webview.postMessage(reply);
        }
      });
  }

  return {
    refresh,
    recordConnection(id: string): void {
      void rememberRecentConnection(globalState, id).then(refresh, refresh);
    },
    resolveWebviewView(view: WebviewView): void {
      currentView = view;
      const { webview } = view;
      webview.options = { enableScripts: true, localResourceRoots: [styles, environmentStyles, scripts] };

      const messages = webview.onDidReceiveMessage((message: unknown) => {
        const request = connectionSidebarRequestSchema.safeParse(message);
        if (!request.success) return;

        const { type, id } = request.data;
        // Seul « connect-saved » accepte un id. Par exemple, { type: 'open-connection', id } est invalide.
        if (id !== undefined && type !== 'connect-saved') return;

        switch (type) {
          case 'load-sidebar-connections':
            return refresh();
          case 'open-connection':
            return openConnection();
          case 'connect-saved':
            if (id !== undefined) openSavedConnection(id);
            return;
        }
      });

      view.onDidDispose(() => {
        messages.dispose();
        currentView = undefined;
      });

      webview.html = connectionSidebarView(webview, styles, environmentStyles, scripts);
    },
  };
}
