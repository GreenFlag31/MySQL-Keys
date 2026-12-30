import { Uri, type Webview } from 'vscode';
import { uiIcon } from '../icons-view';
import { shortcutKeys } from '../shortcuts-view';

export function connectionSidebarView(webview: Webview, styles: Uri, environmentStyles: Uri, actionMenuStyles: Uri, scripts: Uri): string {
  const stylesheet = webview.asWebviewUri(Uri.joinPath(styles, 'connection-sidebar.css'));
  const environmentStylesheet = webview.asWebviewUri(Uri.joinPath(environmentStyles, 'environment-styles.css'));
  const actionMenuStylesheet = webview.asWebviewUri(Uri.joinPath(actionMenuStyles, 'action-menu.css'));
  const script = webview.asWebviewUri(Uri.joinPath(scripts, 'connection-sidebar.mjs'));

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; form-action 'none'; style-src ${webview.cspSource}; script-src ${webview.cspSource}; img-src ${webview.cspSource};">
  <link rel="stylesheet" href="${environmentStylesheet}">
  <link rel="stylesheet" href="${stylesheet}">
  <link rel="stylesheet" href="${actionMenuStylesheet}">
  <title>MySQL Connections</title>
</head>
<body>
  <main>
    <header class="sidebar-intro">
      <h1>Browse your databases</h1>
      <div class="sidebar-intro-description">
        <span class="sidebar-logo"></span>
        <p>Open a saved connection or set up a new one.</p>
      </div>
    </header>

    <button id="open-connection" type="button" class="sidebar-open">
      <span class="sidebar-open-icon">↗</span> Open Connection
    </button>
    <div class="sidebar-shortcuts">
      <div id="sidebar-command-palette-shortcut" class="sidebar-shortcut">
        <span>Command Palette</span>
        ${shortcutKeys('Ctrl', 'Shift', 'P')}
      </div>
      <div class="sidebar-shortcut">
        <span>Move focus</span>
        ${shortcutKeys('Ctrl', '↑ / ↓')}
      </div>
    </div>
    <p class="sidebar-description">A lightweight MySQL client for Visual Studio Code with keyboard shortcuts and a single-panel overview.</p>

    <section class="sidebar-connections">
      <h2>Recent connections</h2>
      <p id="sidebar-connections-status">Loading recent connections…</p>
      <ul id="sidebar-connections-list"></ul>
    </section>
  </main>

  <div id="sidebar-connection-menu" class="action-menu" popover="auto">
    <button type="button" id="sidebar-connect">${uiIcon('connect')} Connect</button>
    <button type="button" id="sidebar-edit" data-menu-divider>${uiIcon('edit')} Edit</button>
    <button type="button" id="sidebar-delete">${uiIcon('delete')} Delete</button>
  </div>

  <template id="sidebar-connection">
    <li>
      <button type="button" class="sidebar-profile">
        <svg class="sidebar-database-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor">
          <ellipse cx="8" cy="3.5" rx="5.5" ry="2"/>
          <path d="M2.5 3.5v9a5.5 2 0 0 0 11 0v-9M2.5 8a5.5 2 0 0 0 11 0"/>
        </svg>
        <span class="sidebar-profile-name"></span>
        <span class="sidebar-environment">
          <span class="environment-dot"></span>
          <span class="sidebar-environment-name"></span>
        </span>
      </button>
    </li>
  </template>
  <script type="module" src="${script}"></script>
</body>
</html>`;
}
