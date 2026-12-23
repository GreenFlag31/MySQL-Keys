import { Uri, type Webview } from 'vscode';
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
    ${databasePickerView('er-database')}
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
    </div>
    <div id="er-viewport" class="er-viewport" hidden></div>
  </main>
  <script defer src="${basecoatRuntime}"></script>
  <script defer src="${comboboxScript}"></script>
  <script type="module" src="${script}"></script>
</body>
</html>`;
}
