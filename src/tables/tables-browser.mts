/// <reference lib="dom" />

import type { TableSummary, TablesReply, TablesRequest } from './tables-interfaces.js';

const numberFormat = new Intl.NumberFormat();
const sizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const sizeUnits = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'];

export function initializeTables(send: (request: TablesRequest) => void, showConnections: () => void) {
  const screen = document.getElementById('tables-screen')!;
  const catalog = document.getElementById('tables-catalog')!;
  const databaseName = document.getElementById('tables-database-name')!;
  const databasePicker = document.getElementById('tables-database-picker')!;
  const databaseSelect = screen.querySelector<HTMLSelectElement>('#tables-database')!;
  const search = screen.querySelector<HTMLInputElement>('#tables-search')!;
  const status = document.getElementById('tables-status')!;
  const results = document.getElementById('tables-results')!;
  const list = document.getElementById('tables-list')!;
  const preview = document.getElementById('tables-preview')!;
  const previewBack = screen.querySelector<HTMLButtonElement>('#tables-back')!;
  const previewTitle = document.getElementById('tables-preview-title')!;
  const previewDatabase = document.getElementById('tables-preview-database')!;
  const previewStatus = document.getElementById('tables-preview-status')!;
  const previewGrid = document.getElementById('tables-preview-grid')!;
  const previewColumns = document.getElementById('tables-preview-columns')!;
  const previewRows = document.getElementById('tables-preview-rows')!;

  let requestId = 0;
  let database = '';
  let tables: TableSummary[] | undefined;

  function start(initialDatabase: string): void {
    screen.hidden = false;
    catalog.hidden = false;
    preview.hidden = true;
    databasePicker.hidden = Boolean(initialDatabase);
    databaseSelect.disabled = true;
    databaseSelect.replaceChildren();

    loadTables(initialDatabase);
    if (initialDatabase) return;

    updateStatus(status, 'Loading databases…');
    send({ type: 'list-databases', requestId: ++requestId });
  }

  function show(): void {
    screen.hidden = false;
    if (!preview.hidden) {
      previewBack.focus();
    } else if (search.disabled) {
      databaseSelect.focus();
    } else {
      search.focus();
    }
  }

  function reset(): void {
    requestId++;
    screen.hidden = true;
    tables = undefined;
    list.replaceChildren();
    previewColumns.replaceChildren();
    previewRows.replaceChildren();
  }

  function loadTables(nextDatabase: string): void {
    database = nextDatabase;
    databaseName.textContent = database;
    tables = undefined;
    results.hidden = true;
    list.replaceChildren();
    search.value = '';
    search.disabled = !database;
    const id = ++requestId;

    if (!database) {
      updateStatus(status, 'Select a database to view its tables.');
      return;
    }

    updateStatus(status, 'Loading tables…');
    search.focus();
    send({ type: 'list-tables', requestId: id, database });
  }

  function receive(reply: TablesReply): void {
    if (reply.requestId !== requestId) return;

    switch (reply.type) {
      case 'databases-loaded': {
        const options = reply.databases.map(name => new Option(name, name));
        databaseSelect.replaceChildren(new Option('Select a database', ''), ...options);
        databaseSelect.disabled = options.length === 0;
        if (options.length === 1) {
          databaseSelect.value = reply.databases[0];
          loadTables(databaseSelect.value);
          return;
        }

        updateStatus(status, options.length ? 'Select a database to view its tables.' : 'No databases available.');
        if (!screen.hidden) databaseSelect.focus();
        break;
      }

      case 'tables-loaded':
        tables = reply.tables;
        renderTableList();
        break;
      case 'table-preview':
        renderPreview(reply.columns, reply.rows);
        break;
      case 'tables-error':
        updateStatus(preview.hidden ? status : previewStatus, reply.text, true);
        break;
    }
  }

  function renderTableList(): void {
    if (!tables) return;

    const term = search.value.trim().toLocaleLowerCase();
    const matches = tables.filter(table => table.name.toLocaleLowerCase().includes(term));

    list.replaceChildren(...matches.map(table => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tables-row';

      const name = document.createElement('span');
      name.className = 'tables-name';
      const text = document.createElement('span');
      text.textContent = table.name;
      name.append(text);

      if (table.kind === 'view') {
        const kind = document.createElement('span');
        kind.className = 'tables-view-label';
        kind.textContent = 'View';
        name.append(kind);
      }

      const records = document.createElement('span');
      records.className = 'tables-count';
      records.textContent = table.rowCount === null ? '—' : numberFormat.format(table.rowCount);

      const size = document.createElement('span');
      size.className = 'tables-count';
      size.textContent = formatSize(table.sizeBytes);

      button.append(name, records, size);
      button.addEventListener('focus', () => selectRow(button));
      button.addEventListener('click', () => {
        selectRow(button);
        openPreview(table.name);
      });

      item.append(button);
      return item;
    }));

    selectRow(list.querySelector('button'));
    results.hidden = matches.length === 0;
    updateStatus(status, matches.length ? '' : term ? 'No matching tables.' : 'No tables in this database.');
  }

  function selectRow(button: HTMLButtonElement | null): void {
    list.querySelector('[data-current]')?.removeAttribute('data-current');
    button?.setAttribute('data-current', '');
  }

  function openPreview(table: string): void {
    catalog.hidden = true;
    preview.hidden = false;
    previewTitle.textContent = table;
    previewDatabase.textContent = database;
    previewGrid.hidden = true;
    previewColumns.replaceChildren();
    previewRows.replaceChildren();
    updateStatus(previewStatus, 'Loading rows…');
    previewBack.focus();

    send({ type: 'preview-table', requestId: ++requestId, database, table });
  }

  function renderPreview(columns: string[], rows: (string | null)[][]): void {
    const header = document.createElement('tr');
    for (const column of columns) {
      const cell = document.createElement('th');
      cell.textContent = column;
      header.append(cell);
    }
    previewColumns.replaceChildren(header);

    previewRows.replaceChildren(...rows.map(values => {
      const row = document.createElement('tr');
      for (const value of values) {
        const cell = document.createElement('td');
        cell.textContent = value ?? 'NULL';
        if (value === null) cell.setAttribute('data-null', '');
        row.append(cell);
      }
      return row;
    }));

    previewGrid.hidden = columns.length === 0;
    const text = rows.length ? `First ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}` : 'No rows in this table.';
    updateStatus(previewStatus, text);
  }

  function backToTables(): void {
    requestId++;
    preview.hidden = true;
    catalog.hidden = false;
    list.querySelector<HTMLButtonElement>('[data-current]')?.focus();
    if (!list.contains(document.activeElement)) search.focus();
  }

  screen.querySelector('#tables-connections')?.addEventListener('click', () => {
    screen.hidden = true;
    showConnections();
  });
  previewBack.addEventListener('click', backToTables);
  preview.addEventListener('keydown', event => {
    if (event.key === 'Escape') backToTables();
  });
  databaseSelect.addEventListener('change', () => loadTables(databaseSelect.value));
  search.addEventListener('input', renderTableList);
  search.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      list.querySelector<HTMLButtonElement>('[data-current]')?.click();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const rows = Array.from(list.querySelectorAll('button'));
      (event.key === 'ArrowDown' ? rows[0] : rows.at(-1))?.focus();
    }
  });
  list.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

    event.preventDefault();
    const rows = Array.from(list.querySelectorAll('button'));
    const current = rows.findIndex(row => row === document.activeElement);
    const next = current + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) search.focus();
    else rows[next]?.focus();
  });

  return { start, show, reset, receive };
}

function updateStatus(element: HTMLElement, text: string, error = false): void {
  element.textContent = text;
  element.hidden = !text;
  element.dataset.state = error ? 'error' : '';
}

function formatSize(bytes: number | null): string {
  if (bytes === null) return '—';
  if (bytes < 1024) return `${numberFormat.format(bytes)} B`;

  const unit = Math.min(Math.floor(Math.log2(bytes) / 10), sizeUnits.length - 1);
  return `${sizeFormat.format(bytes / 1024 ** unit)} ${sizeUnits[unit]}`;
}
