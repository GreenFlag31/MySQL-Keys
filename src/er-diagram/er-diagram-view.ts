import { Uri, type Webview } from 'vscode';
import { dialogHeading } from '../dialog-view';
import { uiIcon } from '../icons-view';
import { shortcutKeys } from '../shortcuts-view';
import { databasePickerView } from '../tables/tables-database-picker-view';

export function erDiagramView(webview: Webview, styles: Uri, scripts: Uri, basecoat: Uri): string {
  const basecoatStylesheet = webview.asWebviewUri(Uri.joinPath(basecoat, 'basecoat.cdn.min.css'));
  const basecoatRuntime = webview.asWebviewUri(Uri.joinPath(basecoat, 'js', 'basecoat.min.js'));
  const comboboxScript = webview.asWebviewUri(Uri.joinPath(basecoat, 'js', 'combobox.min.js'));
  const script = webview.asWebviewUri(Uri.joinPath(scripts, 'er-diagram', 'er-diagram-browser.mjs'));
  const stylesheets = [
    basecoatStylesheet,
    ...['connection/connection-styles.css', 'results/results-styles.css', 'tables/tables-styles.css', 'er-diagram/er-diagram-styles.css']
      .map(path => webview.asWebviewUri(Uri.joinPath(styles, path))),
  ];

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src ${webview.cspSource}; img-src data:;">
  ${stylesheets.map(href => `<link rel="stylesheet" href="${href}">`).join('\n  ')}
  <title>ER diagram</title>
</head>
<body>
  <main class="tables-screen er-screen">
    <h1>${uiIcon('diagram')} ER diagram</h1>
    ${databasePickerView('er-database', { showFavoriteShortcut: false })}
    <div class="results-toolbar er-toolbar">
      <div>
        <p id="er-status" class="feedback">Loading databases…</p>
        <div id="er-summary" class="results-summary" hidden>
          <span id="er-count" class="results-total"></span>
          <span>◷ <time id="er-refreshed"></time></span>
        </div>
      </div>
      <button type="button" class="btn" data-variant="outline" data-size="sm" id="er-refresh" disabled>
        ⟳ Refresh ${shortcutKeys('F4')}
      </button>
    </div>
    <div id="er-legend" class="er-legend" hidden>
      <span><span class="er-key er-primary">PK</span> Primary key</span>
      <span><span class="er-key er-foreign">FK</span> Foreign key</span>
      <span><span class="er-reference-arrow">→</span> References</span>
      <span class="er-relationships-hint">${shortcutKeys('Ctrl', '↑ / ↓')} Browse tables ${shortcutKeys('Enter')} Show relationships</span>
    </div>
    <div id="er-viewport" class="er-viewport" hidden></div>
    <dialog id="er-relationships" class="dialog er-relationships-dialog">
      <form method="dialog">
        ${dialogHeading('diagram', '<h2>Relationships</h2><p><code id="er-relationships-table"></code></p>')}
        <section class="scrollbar scrollbar-thin" tabindex="-1" autofocus>
          <p id="er-relationships-empty" class="feedback" hidden>No foreign key relationships for this table in the diagram.</p>
          <table class="table" hidden>
            <thead>
              <tr>
                <th>Relationship</th>
                <th title="From the selected table to the related table">Cardinality</th>
                <th>Column mapping</th>
              </tr>
            </thead>
            <tbody></tbody>
          </table>
        </section>
        <footer>
          <button type="submit" class="btn" data-variant="outline">Close ${shortcutKeys('Esc')}</button>
        </footer>
      </form>
    </dialog>
  </main>
  <script defer src="${basecoatRuntime}"></script>
  <script defer src="${comboboxScript}"></script>
  <script type="module" src="${script}"></script>
</body>
</html>`;
}
