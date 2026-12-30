import { randomBytes } from 'node:crypto';
import { Uri, type Webview } from 'vscode';
import { dialogHeading } from '../dialog-view';
import { environmentDialog } from '../environments/environment-view';
import { uiIcon } from '../icons-view';
import { connectionImportDialog } from '../import/connection-import-view';
import { shortcut, shortcutKeys } from '../shortcuts-view';
import { tablesView } from '../tables/tables-view';
import { connectionFields } from './connection-fields-view';

export function connectionView(
  webview: Webview,
  styles: Uri,
  scripts: Uri,
  environmentStyles: Uri,
  importStyles: Uri,
  resultsStyles: Uri,
  tableStyles: Uri,
  actionMenuStyles: Uri,
  basecoat: Uri,
): string {
  const basecoatStylesheet = webview.asWebviewUri(Uri.joinPath(basecoat, 'basecoat.cdn.min.css'));
  const basecoatRuntime = webview.asWebviewUri(Uri.joinPath(basecoat, 'js', 'basecoat.min.js'));
  const comboboxScript = webview.asWebviewUri(Uri.joinPath(basecoat, 'js', 'combobox.min.js'));
  const stylesheet = webview.asWebviewUri(Uri.joinPath(styles, 'connection-styles.css'));
  const environmentStylesheet = webview.asWebviewUri(Uri.joinPath(environmentStyles, 'environment-styles.css'));
  const importStylesheet = webview.asWebviewUri(Uri.joinPath(importStyles, 'connection-import-styles.css'));
  const resultsStylesheet = webview.asWebviewUri(Uri.joinPath(resultsStyles, 'results-styles.css'));
  const tableStylesheet = webview.asWebviewUri(Uri.joinPath(tableStyles, 'tables-styles.css'));
  const actionMenuStylesheet = webview.asWebviewUri(Uri.joinPath(actionMenuStyles, 'action-menu.css'));
  const script = webview.asWebviewUri(Uri.joinPath(scripts, 'connection-form.mjs'));
  const styleNonce = randomBytes(16).toString('base64');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; form-action 'none'; style-src ${webview.cspSource} 'nonce-${styleNonce}'; script-src ${webview.cspSource}; img-src ${webview.cspSource};">
  <link rel="stylesheet" href="${basecoatStylesheet}">
  <link rel="stylesheet" href="${actionMenuStylesheet}">
  <link rel="stylesheet" href="${stylesheet}">
  <link rel="stylesheet" href="${environmentStylesheet}">
  <link rel="stylesheet" href="${importStylesheet}">
  <link rel="stylesheet" href="${resultsStylesheet}">
  <link rel="stylesheet" href="${tableStylesheet}">
  <title>MySQL Connection</title>
</head>
<body>
<main id="connection-screen" class="connection-screen">
  <header class="connection-header">
    <h1>New connection</h1>
    <div class="connection-header-actions">
      <a class="btn" data-variant="outline" data-size="sm" href="https://github.com/GreenFlag31/MySQL-Keys"
        target="_blank" rel="noopener noreferrer" title="Open MySQL-Keys on GitHub">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
          <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/>
        </svg>
        GitHub
      </a>
      <button type="button" class="btn" data-variant="outline" data-size="sm" id="connection-new-tab">
        <span class="connection-command-icon">⊞</span> New tab ${shortcutKeys('Ctrl', 'Alt', 'N')}
      </button>
    </div>
  </header>
  <section class="connection-setup">
    <form id="connection-form" autocomplete="off" novalidate>
      ${connectionFields('new')}
    </form>
  </section>
  <div class="connection-illustration">
    <div class="connection-logo"></div>
  </div>

  <div class="connection-actions">
    <button type="submit" class="btn" id="connection-submit" form="connection-form" disabled>Add &amp; Connect</button>
    <button type="button" class="btn" data-variant="outline" id="connection-import-open" disabled>
      ${uiIcon('import')}
      Import existing data from another extension
    </button>
    <p id="connection-feedback" class="feedback" hidden></p>
  </div>

  <section class="saved-connections">
    <div class="saved-connections-heading">
      <h2>Saved connections</h2>
      <div id="connection-navigation" class="shortcut-hints" hidden>${shortcut('Tables', 'Ctrl', '→')}</div>
    </div>
    <div class="shortcut-hints saved-connections-shortcuts">
      ${shortcut('Move focus', 'Ctrl', '↑ / ↓')}
      ${shortcut('Browse connections', '↑', '↓')}
      ${shortcut('Connect', 'Enter')}
    </div>
    <div class="results-toolbar">
      <div>
        <div id="saved-connections-summary" class="results-summary" hidden>
          <span id="saved-connections-count" class="results-total"></span>
          <span>◷ <time id="saved-connections-refreshed"></time></span>
        </div>
        <p id="saved-connections-status" class="feedback">Loading saved connections…</p>
      </div>
      <button type="button" class="btn" data-variant="outline" data-size="sm" id="connection-refresh" title="Reload saved connections and environments" disabled>
        ⟳ Refresh ${shortcutKeys('F4')}
      </button>
    </div>
    <p id="saved-connections-feedback" class="feedback" hidden></p>
    <fieldset id="saved-connections-controls">
      <ul id="saved-connections-list" class="saved-connections-list"></ul>
    </fieldset>
    <template id="saved-connection-menu-icons">${uiIcon('edit')}${uiIcon('disconnect')}${uiIcon('delete')}</template>
  </section>

  ${connectionImportDialog()}
  ${environmentDialog()}
</main>
${tablesView()}
<dialog id="connection-editor" class="dialog connection-editor">
  <form id="connection-edit-form" autocomplete="off" novalidate>
    ${dialogHeading('edit', `<h2>Edit connection</h2>
      <p id="connection-edit-target"></p>`, { environment: true })}
    <section tabindex="-1" autofocus>${connectionFields('edit')}</section>
    <footer>
      <p id="connection-edit-feedback" class="feedback" hidden></p>
      <button type="button" id="connection-edit-cancel" class="btn" data-variant="outline">Cancel</button>
      <button type="submit" class="btn">Save changes</button>
    </footer>
  </form>
</dialog>
<dialog id="connection-delete-dialog" class="dialog connection-delete-dialog">
  <form>
    ${dialogHeading('delete', `<h2>Delete connection</h2>
      <p id="connection-delete-target"></p>`, { environment: true })}
    <section tabindex="-1" autofocus>
      <p>Permanently delete this profile and its saved credentials?</p>
      <p id="connection-delete-active" hidden>This will disconnect the active session in this tab.</p>
    </section>
    <footer>
      <p id="connection-delete-feedback" class="feedback" hidden></p>
      <button type="button" class="btn" data-variant="outline" id="connection-delete-cancel">Cancel ${shortcutKeys('Esc')}</button>
      <button type="submit" class="btn" data-variant="destructive" id="connection-delete-confirm">${uiIcon('delete')} Delete ${shortcutKeys('Ctrl', 'Enter')}</button>
    </footer>
  </form>
</dialog>
<script defer src="${basecoatRuntime}"></script>
<script defer src="${comboboxScript}"></script>
<script type="module" src="${script}" nonce="${styleNonce}"></script>
</body>
</html>`;
}
