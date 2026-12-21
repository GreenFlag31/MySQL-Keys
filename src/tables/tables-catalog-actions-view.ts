import { uiIcon } from '../icons-view';
import { shortcutKeys } from '../shortcuts-view';

export function catalogActionsView(): string {
  return /* html */ `<div id="tables-context-menu" class="dropdown-menu tables-context-menu" popover="manual"
  data-vscode-context='{"preventDefaultContextMenuItems":true}'>
  <div role="menu">
    <button type="button" role="menuitem" id="tables-view-metadata">${uiIcon('table')} View metadata</button>
    <button type="button" role="menuitem" id="tables-delete" data-variant="destructive">${uiIcon('delete')} Delete</button>
  </div>
</div>

<dialog id="tables-metadata" class="dialog tables-metadata-dialog">
  <div>
    <header class="tables-metadata-header">
      <span class="tables-metadata-symbol">${uiIcon('table')}</span>
      <div>
        <h2 id="tables-metadata-target"></h2>
        <p><span id="tables-metadata-kind"></span> · <code id="tables-metadata-database"></code></p>
      </div>
    </header>
    <section class="scrollbar scrollbar-thin">
      <p id="tables-metadata-status" class="feedback" hidden></p>
      <div id="tables-metadata-content" hidden>
        <dl id="tables-metadata-summary" class="tables-metadata-summary" hidden>
          <div><dt>Engine</dt><dd id="tables-metadata-engine"></dd></div>
          <div><dt>Collation</dt><dd id="tables-metadata-collation"></dd></div>
        </dl>
        ${metadataTable('columns', 'Columns', ['Name', 'Type', 'Nullable', 'Default', 'Details'])}
        ${metadataTable('indexes', 'Indexes', ['Name', 'Type', 'Unique', 'Columns'])}
        ${metadataTable('keys', 'Foreign keys', ['Name', 'Columns', 'References'])}
      </div>
    </section>
    <footer>
      <button type="button" class="btn" data-variant="outline" id="tables-metadata-close" autofocus>Close ${shortcutKeys('Esc')}</button>
    </footer>
  </div>
</dialog>

<dialog id="tables-delete-dialog" class="dialog tables-delete-dialog">
  <form>
    <header>
      <h2 id="tables-delete-title"></h2>
      <p><code id="tables-delete-target"></code></p>
      <p id="tables-delete-message"></p>
    </header>
    <footer>
      <p id="tables-delete-status" class="feedback" hidden></p>
      <button type="button" class="btn" data-variant="outline" id="tables-delete-cancel" autofocus>Cancel ${shortcutKeys('Esc')}</button>
      <button type="submit" class="btn" data-variant="destructive" id="tables-delete-confirm">${uiIcon('delete')} Delete ${shortcutKeys('Ctrl', 'Enter')}</button>
    </footer>
  </form>
</dialog>`;
}

function metadataTable(id: string, title: string, headings: string[]): string {
  return /* html */ `<div id="tables-metadata-${id}" class="tables-metadata-section" hidden>
  <h3>${title}</h3>
  <div class="tables-metadata-grid">
    <table class="table">
      <thead><tr>${headings.map(heading => `<th>${heading}</th>`).join('')}</tr></thead>
      <tbody></tbody>
    </table>
  </div>
</div>`;
}
