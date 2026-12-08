import { randomBytes } from 'node:crypto';
import { Uri, type Webview } from 'vscode';
import { environmentDialog } from '../environments/environment-view';
import { shortcut, shortcutKeys } from '../shortcuts-view';
import { tablesView } from '../tables/tables-view';
import { connectionFields } from './connection-fields-view';

export function connectionView(webview: Webview, styles: Uri, scripts: Uri, environmentStyles: Uri, tableStyles: Uri, basecoat: Uri): string {
  const basecoatStylesheet = webview.asWebviewUri(Uri.joinPath(basecoat, 'basecoat.cdn.min.css'));
  const basecoatRuntime = webview.asWebviewUri(Uri.joinPath(basecoat, 'js', 'basecoat.min.js'));
  const comboboxScript = webview.asWebviewUri(Uri.joinPath(basecoat, 'js', 'combobox.min.js'));
  const stylesheet = webview.asWebviewUri(Uri.joinPath(styles, 'connection-styles.css'));
  const environmentStylesheet = webview.asWebviewUri(Uri.joinPath(environmentStyles, 'environment-styles.css'));
  const tableStylesheet = webview.asWebviewUri(Uri.joinPath(tableStyles, 'tables-styles.css'));
  const script = webview.asWebviewUri(Uri.joinPath(scripts, 'connection-form.mjs'));
  const styleNonce = randomBytes(16).toString('base64');

  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; form-action 'none'; style-src ${webview.cspSource} 'nonce-${styleNonce}'; script-src ${webview.cspSource}; img-src ${webview.cspSource};">
  <link rel="stylesheet" href="${basecoatStylesheet}">
  <link rel="stylesheet" href="${stylesheet}">
  <link rel="stylesheet" href="${environmentStylesheet}">
  <link rel="stylesheet" href="${tableStylesheet}">
  <title>MySQL Connection</title>
</head>
<body>
<main id="connection-screen" class="connection-screen">
  <header class="connection-header">
    <h1>New connection</h1>
    <button type="button" class="btn" data-variant="outline" data-size="sm" id="connection-new-tab">
      <span class="connection-command-icon">⊞</span> New tab ${shortcutKeys('Ctrl', 'Alt', 'N')}
    </button>
  </header>
  <section class="connection-setup">
    <form id="connection-form" autocomplete="off">
      ${connectionFields('new')}

      <div class="actions">
        <button type="submit" class="btn" disabled>Add &amp; Connect</button>
        <p id="connection-feedback" class="feedback" hidden></p>
      </div>
    </form>
  </section>
  <div class="connection-illustration">
    <div class="connection-logo"></div>
  </div>

  <section class="saved-connections">
    <div class="saved-connections-heading">
      <h2>Saved connections</h2>
      <div class="saved-connections-actions">
        <div id="connection-navigation" class="shortcut-hints" hidden>${shortcut('Tables', 'Ctrl', '→')}</div>
        <button type="button" class="btn" data-variant="ghost" data-size="sm" id="connection-refresh" title="Reload saved connections and environments" disabled>
          <span class="connection-command-icon">⟳</span> Refresh
        </button>
      </div>
    </div>
    <p id="saved-connections-status" class="feedback">Loading saved connections…</p>
    <p id="saved-connections-feedback" class="feedback" hidden></p>
    <fieldset id="saved-connections-controls">
      <div class="shortcut-hints saved-connections-shortcuts">
        ${shortcut('Move focus', 'Ctrl', '↑ / ↓')}
        ${shortcut('Browse connections', '↑', '↓')}
        ${shortcut('Connect', 'Enter')}
      </div>
      <ul id="saved-connections-list" class="saved-connections-list"></ul>
    </fieldset>
  </section>

  <dialog id="connection-editor" class="dialog connection-editor">
    <form id="connection-edit-form" autocomplete="off">
      <header><h2>Edit connection</h2></header>
      <section>${connectionFields('edit')}</section>
      <footer>
        <p id="connection-edit-feedback" class="feedback" hidden></p>
        <button type="button" id="connection-edit-cancel" class="btn" data-variant="outline">Cancel</button>
        <button type="submit" class="btn">Save changes</button>
      </footer>
    </form>
  </dialog>
  ${environmentDialog()}
</main>
${tablesView()}
<script defer src="${basecoatRuntime}"></script>
<script defer src="${comboboxScript}"></script>
<script type="module" src="${script}" nonce="${styleNonce}"></script>
</body>
</html>`;
}
