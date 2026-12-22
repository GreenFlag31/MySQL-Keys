import { dialogHeading } from '../dialog-view';
import { environmentBanner } from '../environments/environment-view';
import { shortcut, shortcutKeys } from '../shortcuts-view';
import { catalogActionsView } from './tables-catalog-actions-view';
import { recordsView } from './tables-records-view';
import { MAX_QUERY_LENGTH } from './tables-validation';

export function tablesView(): string {
  return `<main id="tables-screen" class="tables-screen" hidden>
  ${environmentBanner()}
  <section id="tables-catalog" class="tables-catalog">
    <header class="tables-navigation">
      <button type="button" class="btn" data-variant="ghost" data-size="sm" id="tables-connections">← Connections ${shortcutKeys('Ctrl', '←')}</button>
      <button type="button" class="btn" data-variant="ghost" data-size="sm" id="tables-forward" hidden>${shortcutKeys('Ctrl', '→')} Records →</button>
    </header>
    <div class="tables-catalog-heading">
      <h1>Tables</h1>
      <div class="tables-create-actions">
        <button type="button" class="btn" data-variant="outline" data-size="sm" id="tables-create-database" disabled>＋ Create database</button>
        <button type="button" class="btn" data-variant="outline" data-size="sm" id="tables-create-table" title="Select a database first." disabled>＋ Create table</button>
      </div>
    </div>

    <div class="tables-database-picker">
      <div class="tables-database-heading">
        <label class="label" for="tables-database">Database</label>
        <div class="shortcut-hints tables-database-hints">
          ${shortcut('Toggle favorite', 'Alt', 'Enter')}
        </div>
      </div>
      <div id="tables-database-picker" class="combobox" data-auto-highlight="true">
        <input id="tables-database" class="input" type="search" role="combobox" aria-controls="tables-database-options"
          placeholder="Search databases…" autocomplete="off" spellcheck="false" disabled>
        <input type="hidden">
        <div data-popover aria-hidden="true">
          <div id="tables-database-options" class="scrollbar scrollbar-thin" role="listbox" data-empty="No matching databases."></div>
        </div>
      </div>
    </div>

    <div class="tables-search">
      <input id="tables-search" class="input" type="search" placeholder="Search tables…" spellcheck="false" disabled>
      <div class="shortcut-hints tables-search-hints">
        ${shortcut('Move focus', 'Ctrl', '↑ / ↓')}
        ${shortcut('Browse tables', '↑', '↓')}
        ${shortcut('Select', 'Enter')}
        ${shortcut('Table actions', '→')}
      </div>
    </div>

    <div class="results-toolbar">
      <div>
        <div id="tables-summary" class="results-summary" hidden>
          <span id="tables-count" class="results-total" title="Tables and views in this database" hidden></span>
          <span>◷ <time id="tables-refreshed"></time></span>
          <span id="tables-query-timing" title="MySQL round trip for the table list query" hidden>⏱ Query <span id="tables-duration"></span></span>
        </div>
        <p id="tables-status" class="feedback" hidden></p>
      </div>
      <button type="button" class="btn" data-variant="outline" data-size="sm" id="tables-refresh" disabled>
        ⟳ Refresh ${shortcutKeys('F4')}
      </button>
    </div>
    <div id="tables-results" hidden>
      <div class="tables-columns">
        <span>Name</span>
        <span>Est. rows</span>
        <span>Size</span>
      </div>
      <ul id="tables-list" class="tables-list" data-vscode-context='{"preventDefaultContextMenuItems":true}'></ul>
    </div>

    ${catalogActionsView()}

    <dialog id="tables-create-dialog" class="dialog tables-create-dialog">
      <form>
        ${dialogHeading('add', `<h2 id="tables-create-title"></h2>
          <p id="tables-create-target" class="dialog-identifier" hidden></p>`, { environment: true })}
        <section>
          <div id="tables-create-sql" class="sql-editor">
            <textarea class="textarea" rows="5" wrap="off" spellcheck="false" autocomplete="off" maxlength="${MAX_QUERY_LENGTH}"></textarea>
          </div>
        </section>
        <footer>
          <p id="tables-create-status" class="feedback" hidden></p>
          <button type="button" class="btn" data-variant="outline" id="tables-create-cancel">Cancel ${shortcutKeys('Esc')}</button>
          <button type="submit" class="btn" title="Run query (Ctrl+Enter)"><span class="sql-run-icon"></span>Run ${shortcutKeys('Ctrl', 'Enter')}</button>
        </footer>
      </form>
    </dialog>
  </section>

  ${recordsView()}
</main>`;
}
