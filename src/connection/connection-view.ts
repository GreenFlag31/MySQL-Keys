import { Uri, type Webview } from 'vscode';
import { environmentBanner, environmentDialog } from '../environments/environment-view';
import { shortcut } from '../shortcuts-view';
import { tablesView } from '../tables/tables-view';

export function connectionView(webview: Webview, styles: Uri, scripts: Uri, environmentStyles: Uri, tableStyles: Uri, basecoat: Uri): string {
  const basecoatStylesheet = webview.asWebviewUri(Uri.joinPath(basecoat, 'basecoat.cdn.min.css'));
  const basecoatRuntime = webview.asWebviewUri(Uri.joinPath(basecoat, 'js', 'basecoat.min.js'));
  const comboboxScript = webview.asWebviewUri(Uri.joinPath(basecoat, 'js', 'combobox.min.js'));
  const stylesheet = webview.asWebviewUri(Uri.joinPath(styles, 'connection-styles.css'));
  const environmentStylesheet = webview.asWebviewUri(Uri.joinPath(environmentStyles, 'environment-styles.css'));
  const tableStylesheet = webview.asWebviewUri(Uri.joinPath(tableStyles, 'tables-styles.css'));
  const script = webview.asWebviewUri(Uri.joinPath(scripts, 'connection-form.mjs'));

  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; form-action 'none'; style-src ${webview.cspSource}; script-src ${webview.cspSource};">
  <link rel="stylesheet" href="${basecoatStylesheet}">
  <link rel="stylesheet" href="${stylesheet}">
  <link rel="stylesheet" href="${environmentStylesheet}">
  <link rel="stylesheet" href="${tableStylesheet}">
  <title>MySQL Connection</title>
</head>
<body>
<div id="connection-screen" class="connection-screen">
  <main>
    ${environmentBanner()}
    <h1>Connect to MySQL</h1>
    <div id="connection-navigation" class="shortcut-hints" hidden>${shortcut('Tables', 'Ctrl', '→')}</div>
    <form id="connection-form" autocomplete="off">
      <fieldset>
        <div class="profile-fields">
          <label for="label">
            Connection name
            <input id="label" name="label" class="input" type="text" placeholder="e.g. Inventory" spellcheck="false" required>
          </label>
          <div class="environment-field">
            <label for="environment">Environment</label>
            <div class="environment-controls">
              <select id="environment" name="environment" class="select" required></select>
              <button id="edit-environment" type="button" class="btn" data-variant="outline" data-size="icon" title="Edit selected environment" disabled>⚙</button>
            </div>
          </div>
        </div>
        <div class="server-fields">
          <label for="host">
            Host
            <input id="host" name="host" class="input" type="text" placeholder="127.0.0.1" spellcheck="false" required>
          </label>
          <label for="port">
            Port
            <input id="port" name="port" class="input" type="number" min="1" max="65535" step="1" value="3306" required>
          </label>
        </div>
        <div class="account-fields">
          <label for="user">
            Username
            <input id="user" name="user" class="input" type="text" spellcheck="false" required>
          </label>
          <label for="password">
            Password
            <input id="password" name="password" class="input" type="password">
          </label>
        </div>
        <label for="database">
          <span>Database <span class="optional">Optional</span></span>
          <input id="database" name="database" class="input" type="text" spellcheck="false">
        </label>
      </fieldset>

      <div class="actions">
        <button type="submit" class="btn" disabled>Save &amp; Connect</button>
        <p id="connection-feedback" class="feedback" data-state="disconnected">Not connected</p>
      </div>
    </form>

    <section class="saved-connections">
      <h2>Saved connections</h2>
      <p id="saved-connections-status" class="feedback">Loading saved connections…</p>
      <fieldset id="saved-connections-controls">
        <ul id="saved-connections-list" class="saved-connections-list"></ul>
      </fieldset>
    </section>
    ${environmentDialog()}
  </main>
  <div class="connection-illustration">
    <div class="database-cylinder">
      <span></span>
      <span></span>
    </div>
  </div>
</div>
${tablesView()}
<script defer src="${basecoatRuntime}"></script>
<script defer src="${comboboxScript}"></script>
<script type="module" src="${script}"></script>
</body>
</html>`;
}
