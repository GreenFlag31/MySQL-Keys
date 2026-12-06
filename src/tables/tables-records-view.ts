export function recordsView(navigationHint: string): string {
  return /* html */ `<section id="tables-preview" class="records" hidden>
  <header class="tables-navigation">
    <button type="button" class="btn" data-variant="ghost" data-size="sm" id="tables-back">← Tables</button>
    ${navigationHint}
  </header>

  <div class="records-heading">
    <code id="tables-preview-database"></code>
    <span>/</span>
    <h1 id="tables-preview-title"></h1>
  </div>

  <form id="records-query" class="records-query">
    <textarea id="records-sql" class="textarea" rows="1" wrap="off" spellcheck="false" autocomplete="off" maxlength="100000"
      placeholder="SELECT …" title="Enter to run · Shift+Enter for a new line"></textarea>
    <button type="submit" class="btn" data-size="sm" title="Run SELECT">▸ Run</button>
    <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-reset-sql">Reset</button>
  </form>

  <div class="records-toolbar">
    <div>
      <div id="records-summary" class="records-summary" hidden>
        <span id="records-count"></span>
        <span>◷ <time id="records-refreshed"></time></span>
        <span title="MySQL round trip for the page query">⏱ Query <span id="records-duration"></span></span>
      </div>
      <p id="tables-preview-status" class="feedback" hidden></p>
    </div>
    <div id="records-pagination" class="records-pagination" hidden>
      <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-previous" title="Previous page">‹ Previous</button>
      <span id="records-page"></span>
      <button type="button" class="btn" data-variant="outline" data-size="sm" id="records-next" title="Next page">Next ›</button>
    </div>
  </div>

  <div id="tables-preview-grid" class="tables-preview-grid" data-vscode-context='{"preventDefaultContextMenuItems":true}' hidden>
    <table class="table">
      <thead id="tables-preview-columns"></thead>
      <tbody id="tables-preview-rows"></tbody>
    </table>
  </div>

  <div id="record-menu" class="dropdown-menu record-menu" popover="manual" data-vscode-context='{"preventDefaultContextMenuItems":true}'>
    <div role="menu">
      <button type="button" role="menuitem" id="record-edit">✎ Edit</button>
      <button type="button" role="menuitem" id="record-view-json">{ } View as JSON</button>
    </div>
  </div>

  <dialog id="record-json" class="dialog record-dialog">
    <div>
      <header><h2>Record as JSON</h2></header>
      <section><pre id="record-json-content"></pre></section>
      <footer>
        <p id="record-copy-status" class="feedback" hidden></p>
        <button type="button" class="btn" data-variant="outline" id="record-json-close">Close</button>
        <button type="button" class="btn" id="record-copy">Copy JSON</button>
      </footer>
    </div>
  </dialog>

  <dialog id="record-editor" class="dialog record-dialog">
    <form id="record-edit-form">
      <header><h2>Edit record</h2></header>
      <section id="record-edit-fields"></section>
      <footer>
        <p id="record-edit-status" class="feedback" hidden></p>
        <button type="button" class="btn" data-variant="outline" id="record-edit-cancel">Cancel</button>
        <button type="submit" class="btn" id="record-save">Save changes</button>
      </footer>
    </form>
  </dialog>
</section>`;
}
