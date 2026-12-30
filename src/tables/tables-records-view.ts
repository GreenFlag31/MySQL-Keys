import { dialogHeading } from '../dialog-view';
import { uiIcon } from '../icons-view';
import { shortcut, shortcutKeys } from '../shortcuts-view';
import { MAX_QUERY_LENGTH } from './tables-validation';

export function recordsView(): string {
  return `<section id="tables-preview" class="records" hidden>
  <header class="tables-navigation">
    <button type="button" class="btn" data-variant="ghost" data-size="sm" id="tables-back" title="Back to tables (Ctrl+Left)">← Tables ${shortcutKeys('Ctrl', '←')}</button>
  </header>

  <div class="records-heading">
    <code id="tables-preview-database"></code>
    <span>/</span>
    <h1 id="tables-preview-title"></h1>
    <div class="records-actions">
      <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-add" disabled>＋ Add record</button>
      <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-delete" disabled>
        ${uiIcon('delete')} Delete selected <span id="records-selected-count" hidden></span>
      </button>
    </div>
  </div>

  <form id="records-query" class="records-query">
    <div id="records-sql" class="sql-editor">
      <textarea class="textarea" rows="1" wrap="off" spellcheck="false" autocomplete="off" maxlength="${MAX_QUERY_LENGTH}"
        placeholder="SELECT …"></textarea>
    </div>
    <button type="submit" class="btn" data-size="sm" title="Run query (Ctrl+Enter)"><span class="sql-run-icon"></span>Run</button>
    <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-reset-sql">Reset</button>
    <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-refresh" disabled>
      ⟳ Refresh ${shortcutKeys('F4')}
    </button>
  </form>
  <p id="records-query-error" class="feedback" hidden></p>
  <div class="shortcut-hints records-query-hints">
    ${shortcut('Run query', 'Ctrl', 'Enter')}
    ${shortcut('SQL suggestions', 'Ctrl', 'Space')}
    ${shortcut('Accept suggestion', 'Tab')}
    ${shortcut('Query / records', 'Ctrl', '↑ / ↓')}
    ${shortcut('Browse records', '↑', '↓')}
    ${shortcut('Record actions', '→')}
  </div>

  <div class="results-toolbar">
    <div>
      <div id="records-summary" class="results-summary" hidden>
        <span id="records-count" class="results-total"></span>
        <span>◷ <time id="records-refreshed"></time></span>
        <span title="MySQL round trip for the page query">⏱ Query <span id="records-duration"></span></span>
      </div>
      <p id="tables-preview-status" class="feedback" hidden></p>
    </div>
    <div id="records-pagination" class="records-pagination" hidden>
      <div class="button-group">
        <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-first" title="First page">« First</button>
        <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-previous" title="Previous page">‹ Previous</button>
      </div>
      <span id="records-page"></span>
      <div class="button-group">
        <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-next" title="Next page">Next ›</button>
        <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-last" title="Last page">Last »</button>
      </div>
    </div>
  </div>

  <div id="tables-preview-grid" class="tables-preview-grid scrollbar scrollbar-thin" data-vscode-context='{"preventDefaultContextMenuItems":true}' hidden>
    <table class="table">
      <thead id="tables-preview-columns"></thead>
      <tbody id="tables-preview-rows"></tbody>
    </table>
  </div>
  <p id="records-row-restriction" class="feedback records-row-restriction" hidden></p>

  <div id="record-menu" class="action-menu" role="menu" popover="manual" data-vscode-context='{"preventDefaultContextMenuItems":true}'>
    <button type="button" role="menuitem" id="record-view-json">${uiIcon('code')} View as JSON</button>
    <button type="button" role="menuitem" id="record-edit">${uiIcon('edit')} Edit</button>
    <button type="button" role="menuitem" id="record-delete">${uiIcon('delete')} Delete</button>
  </div>

  <dialog id="record-json" class="dialog record-dialog">
    <div>
      ${dialogHeading('code', `<h2>Record as JSON</h2>
        <p id="record-json-target"></p>`, { environment: true })}
      <section class="scrollbar scrollbar-thin" tabindex="-1" autofocus><pre id="record-json-content"></pre></section>
      <footer>
        <p id="record-copy-status" class="feedback" hidden></p>
        <button type="button" class="btn" data-variant="outline" id="record-json-close">Close ${shortcutKeys('Esc')}</button>
        <button type="button" class="btn" id="record-copy">Copy JSON ${shortcutKeys('Enter')}</button>
      </footer>
    </div>
  </dialog>

  <dialog id="record-editor" class="dialog record-dialog">
    <form id="record-edit-form">
      ${dialogHeading('table', `<h2 id="record-editor-title">Edit record</h2>
        <p id="record-edit-target"></p>`, { environment: true })}
      <section id="record-edit-fields" class="scrollbar scrollbar-thin" tabindex="-1" autofocus></section>
      <footer>
        <p id="record-edit-status" class="feedback" hidden></p>
        <button type="button" class="btn" data-variant="outline" id="record-edit-cancel">Cancel ${shortcutKeys('Esc')}</button>
        <button type="submit" class="btn" id="record-save">
          <span id="record-save-label">Save changes</span>
          ${shortcutKeys('Ctrl', 'Enter')}
        </button>
      </footer>
    </form>
  </dialog>

  <dialog id="record-delete-dialog" class="dialog record-dialog">
    <form id="record-delete-form">
      ${dialogHeading('delete', `<h2 id="record-delete-title">Delete selected records</h2>
        <p id="record-delete-target"></p>`, { environment: true })}
      <section class="scrollbar scrollbar-thin" tabindex="-1" autofocus>
        <p id="record-delete-message"></p>
        <p id="record-delete-key" hidden><code></code></p>
      </section>
      <footer>
        <p id="record-delete-status" class="feedback" hidden></p>
        <button type="button" class="btn" data-variant="outline" id="record-delete-cancel">Cancel ${shortcutKeys('Esc')}</button>
        <button type="submit" class="btn" data-variant="destructive" id="record-delete-confirm">${uiIcon('delete')} Delete ${shortcutKeys('Ctrl', 'Enter')}</button>
      </footer>
    </form>
  </dialog>

  <dialog id="record-query-dialog" class="dialog record-dialog">
    <form id="record-query-confirmation">
      ${dialogHeading('code', `<h2>Run query without WHERE?</h2>
        <p id="record-query-target"></p>`, { environment: true })}
      <section class="scrollbar scrollbar-thin" tabindex="-1" autofocus>
        <p id="record-query-warning"></p>
        <pre id="record-query-text"></pre>
      </section>
      <footer>
        <button type="button" class="btn" data-variant="outline" id="record-query-cancel">Cancel ${shortcutKeys('Esc')}</button>
        <button type="submit" class="btn" data-variant="destructive" id="record-query-confirm">Run query ${shortcutKeys('Ctrl', 'Enter')}</button>
      </footer>
    </form>
  </dialog>
</section>`;
}
