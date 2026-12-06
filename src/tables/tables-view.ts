export function tablesView(): string {
  return /* html */ `<main id="tables-screen" class="tables-screen" hidden>
  <button type="button" class="tables-back" id="tables-connections">← Connections</button>

  <section id="tables-catalog">
    <header class="tables-heading">
      <h1>Tables</h1>
      <code id="tables-database-name"></code>
    </header>

    <label id="tables-database-picker" class="tables-database-picker" hidden>
      Database
      <select id="tables-database" disabled></select>
    </label>

    <div class="tables-search">
      <input id="tables-search" type="search" placeholder="Search tables…" spellcheck="false" disabled>
    </div>

    <p id="tables-status" class="feedback" hidden></p>
    <div id="tables-results" hidden>
      <div class="tables-columns">
        <span>Name</span>
        <span>Est. rows</span>
        <span>Size</span>
      </div>
      <ul id="tables-list" class="tables-list"></ul>
    </div>
  </section>

  <section id="tables-preview" hidden>
    <button type="button" class="tables-back" id="tables-back">← Tables</button>
    <header class="tables-heading">
      <h1 id="tables-preview-title"></h1>
      <code id="tables-preview-database"></code>
    </header>
    <p id="tables-preview-status" class="feedback"></p>
    <div id="tables-preview-grid" class="tables-preview-grid" hidden>
      <table>
        <thead id="tables-preview-columns"></thead>
        <tbody id="tables-preview-rows"></tbody>
      </table>
    </div>
  </section>
</main>`;
}
