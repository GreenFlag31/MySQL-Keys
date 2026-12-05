import { Uri, type Webview } from 'vscode';

export function connectionView(webview: Webview, styles: Uri, scripts: Uri): string {
  const stylesheet = webview.asWebviewUri(Uri.joinPath(styles, 'connection-styles.css'));
  const script = webview.asWebviewUri(Uri.joinPath(scripts, 'connection-form.mjs'));

  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; form-action 'none'; style-src ${webview.cspSource}; script-src ${webview.cspSource};">
  <link rel="stylesheet" href="${stylesheet}">
  <title>MySQL Connection</title>
</head>
<body>
  <main aria-labelledby="connection-title">
    <h1 id="connection-title">Connect to MySQL</h1>
    <form id="connection-form" autocomplete="off">
      <fieldset aria-label="Connection settings">
        <div class="server-fields">
          <label for="host">
            Host
            <input id="host" name="host" type="text" placeholder="127.0.0.1" spellcheck="false" required>
          </label>
          <label for="port">
            Port
            <input id="port" name="port" type="number" min="1" max="65535" step="1" value="3306" required>
          </label>
        </div>
        <div class="account-fields">
          <label for="user">
            Username
            <input id="user" name="user" type="text" spellcheck="false" required>
          </label>
          <label for="password">
            Password
            <input id="password" name="password" type="password">
          </label>
        </div>
        <label for="database">
          <span>Database <span class="optional">Optional</span></span>
          <input id="database" name="database" type="text" spellcheck="false">
        </label>
      </fieldset>

      <div class="actions">
        <button type="submit" disabled>Connect</button>
        <p id="connection-feedback" class="feedback" role="status" aria-atomic="true" data-state="disconnected">Not connected</p>
      </div>
    </form>
  </main>
  <div class="connection-illustration" aria-hidden="true">
    <span class="schema-table"></span>
    <span class="schema-table"></span>
  </div>
  <script type="module" src="${script}"></script>
</body>
</html>`;
}
