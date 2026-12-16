import { CWEIJAN_EXTENSION_ID } from './connection-import-validation';

export function connectionImportDialog(): string {
  return /* html */ `<dialog id="connection-import" class="dialog connection-import">
    <form>
      <header><h2>Import connections</h2></header>
      <section>
        <label class="connection-import-source">
          <span>Source extension</span>
          <select id="connection-import-source" class="select">
            <option value="${CWEIJAN_EXTENSION_ID}" selected>MySQL — ${CWEIJAN_EXTENSION_ID}</option>
          </select>
        </label>
        <p id="connection-import-summary" class="feedback" hidden></p>
        <div id="connection-import-results" hidden>
          <div class="connection-import-table">
            <table class="table">
              <thead>
                <tr>
                  <th>Name</th><th>Server</th><th>User</th><th>Database</th><th>Environment</th><th></th>
                </tr>
              </thead>
              <tbody></tbody>
            </table>
          </div>
          <p class="connection-import-environment-note">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round">
              <circle cx="12" cy="12" r="9"/>
              <path d="M12 11v5m0-8h.01"/>
            </svg>
            <span><strong id="connection-import-default-environment">DEV</strong> is the default for writable connections.
              Review each environment and adjust it in Saved connections after importing.</span>
          </p>
        </div>
        <p id="connection-import-feedback" class="feedback" hidden></p>
        <template id="connection-import-remove-template">
          <button type="button" class="btn connection-import-remove" data-variant="ghost" data-size="icon-sm">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>
            </svg>
          </button>
        </template>
      </section>
      <footer>
        <button type="button" class="btn" data-variant="outline" id="connection-import-cancel">Cancel</button>
        <button type="submit" class="btn">Import</button>
      </footer>
    </form>
  </dialog>`;
}
