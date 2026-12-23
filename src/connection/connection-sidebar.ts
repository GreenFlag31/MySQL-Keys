import { Uri, type ExtensionContext, type Webview, type WebviewView } from 'vscode';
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
  let currentWebview: Webview | undefined;

  function refresh(): void {
    const webview = currentWebview;
    if (!webview) return;

    void loadSidebarConnections(globalState, secrets)
      .then(connections => ({ connections }))
      .catch((): ConnectionSidebarReply => ({ error: true }))
      .then(reply => webview.postMessage(reply));
  }

  return {
    refresh,
    recordConnection(id: string): void {
      void rememberRecentConnection(globalState, id).then(refresh, refresh);
    },
    /** Only the action that opens a saved connection accepts a profile ID. */
    resolveWebviewView(view: WebviewView): void {
      const { webview } = view;
      currentWebview = webview;
      webview.options = { enableScripts: true, localResourceRoots: [styles, environmentStyles, scripts] };

      const messages = webview.onDidReceiveMessage((message: unknown) => {
        const request = connectionSidebarRequestSchema.safeParse(message);
        if (!request.success) return;

        const { type, id } = request.data;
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
        currentWebview = undefined;
      });

      webview.html = connectionSidebarView(webview, styles, environmentStyles, scripts);
    },
  };
}
