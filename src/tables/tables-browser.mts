/// <reference lib="dom" />

import { renderEnvironmentBadge } from '../environments/environment-badge.mjs';
import type { Environment } from '../environments/environment-interfaces.js';
import type { OpenErDiagramRequest } from '../er-diagram/er-diagram-interfaces.js';
import { initializeRefreshedTime } from '../results/results-refreshed-time.mjs';
import type { DatabaseFavoriteSaved, SetDatabaseFavoriteRequest, TableSummary, TablesReply, TablesRequest } from './tables-interfaces.js';
import { initializeCatalogActions } from './tables-catalog-actions.mjs';
import { initializeCreateDialog } from './tables-create-dialog.mjs';
import { initializeDatabasePicker } from './tables-databases.mjs';
import { updateStatus } from './tables-feedback.mjs';
import { formatQueryDuration } from './tables-format.mjs';
import { initializeRecords } from './tables-records.mjs';

const NUMBER_FORMAT = new Intl.NumberFormat();
const SIZE_FORMAT = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const SIZE_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'];

type Screen = 'connections' | 'catalog' | 'records';

/**
 * Catch Ctrl+Arrow before Basecoat uses it to move through database options.
 * Use F4 to refresh the current screen. VS Code also uses it for search results.
 */
export function initializeTables(
  send: (request: TablesRequest | SetDatabaseFavoriteRequest | OpenErDiagramRequest) => void,
  setConnectionsVisible: (visible: boolean) => void,
  copy: (text: string) => void,
) {
  const screen = document.getElementById('tables-screen')!;
  const catalog = document.getElementById('tables-catalog')!;
  const search = screen.querySelector<HTMLInputElement>('#tables-search')!;
  const connections = screen.querySelector<HTMLButtonElement>('#tables-connections')!;
  const forward = screen.querySelector<HTMLButtonElement>('#tables-forward')!;
  const createDatabase = screen.querySelector<HTMLButtonElement>('#tables-create-database')!;
  const createTable = screen.querySelector<HTMLButtonElement>('#tables-create-table')!;
  const diagram = screen.querySelector<HTMLButtonElement>('#tables-er-diagram')!;
  const refresh = screen.querySelector<HTMLButtonElement>('#tables-refresh')!;
  const status = document.getElementById('tables-status')!;
  const summary = document.getElementById('tables-summary')!;
  const tableCount = document.getElementById('tables-count')!;
  const refreshed = initializeRefreshedTime(screen.querySelector<HTMLTimeElement>('#tables-refreshed')!);
  const queryTiming = document.getElementById('tables-query-timing')!;
  const duration = document.getElementById('tables-duration')!;
  const results = document.getElementById('tables-results')!;
  const list = document.getElementById('tables-list')!;
  const environmentBadges = screen.querySelectorAll<HTMLElement>('[data-dialog-environment]');

  let active: Screen = 'connections';
  let requestId = 0;
  let databaseRequest: { id: number; initialDatabase: string; refreshTables: boolean } | undefined;
  let tableRequest: number | undefined;
  let connected = false;
  let database: string | undefined;
  let tables: TableSummary[] | undefined;

  const databasePicker = initializeDatabasePicker(
    document.getElementById('tables-database-picker')!,
    selected => {
      if (selected !== database) loadTables(selected);
      if (active === 'catalog') search.focus();
    },
    (name, favorite) => send({ type: 'set-database-favorite', database: name, favorite }),
  );
  const catalogControls = [createDatabase, createTable, diagram, databasePicker.input, search];
  const records = initializeRecords(send, () => ++requestId, copy);
  const actions = initializeCatalogActions(send, () => ++requestId, () => {
    if (!database) return;

    loadTables(database, search.value);
    focusCatalog();
  });
  const creation = initializeCreateDialog(send, () => ++requestId, type => {
    if (type === 'create-database') loadDatabases(databaseRequest?.initialDatabase ?? '');
    else if (database) loadTables(database);
  });

  function navigate(next: Screen): void {
    active = next;
    setConnectionsVisible(next === 'connections');
    screen.hidden = next === 'connections';
    screen.dataset.screen = next;
    catalog.hidden = next !== 'catalog';
    refreshed.setVisible(next === 'catalog');
    records.setVisible(next === 'records');

    if (next !== 'catalog') {
      databasePicker.close();
      actions.closeMenu();
      return;
    }

    forward.hidden = !records.hasTable();
    focusCatalog();
  }

  function focusCatalog(): void {
    const target = database ? search : databasePicker.input.disabled ? connections : databasePicker.input;
    target.focus({ preventScroll: true });
  }

  function start(initialDatabase: string, favoriteDatabases: string[]): void {
    connected = true;
    database = undefined;
    clearTableList();
    refreshed.clear();
    summary.hidden = true;
    search.disabled = true;
    search.readOnly = true;
    databasePicker.setDatabases([], favoriteDatabases);
    databasePicker.setSelection('');
    actions.reset();
    creation.reset();
    navigate('catalog');
    loadDatabases(initialDatabase);
  }

  function loadDatabases(initialDatabase: string, refreshTables = false): void {
    if (!database) updateStatus(status, 'Loading databases…');
    databaseRequest = { id: ++requestId, initialDatabase, refreshTables };
    updateCatalogControls();
    send({ type: 'list-databases', requestId: databaseRequest.id });
  }

  /**
   * Keep the old table list visible during refresh, with its actions disabled.
   */
  function updateCatalogControls(): void {
    refresh.disabled = !connected || databaseRequest !== undefined || tableRequest !== undefined;
    diagram.disabled = !connected;
    results.inert = databaseRequest?.refreshTables === true;
    forward.disabled = results.inert;
  }

  function reload(): void {
    if (refresh.disabled) return;

    loadDatabases('', true);
  }

  function reset(): void {
    connected = false;
    database = undefined;
    databaseRequest = undefined;
    clearTableList();
    updateCatalogControls();
    refreshed.clear();
    records.setConnectionTitle('');
    actions.reset();
    creation.reset();
    navigate('connections');
  }

  function loadTables(nextDatabase: string, searchTerm = ''): void {
    database = nextDatabase;
    creation.setDatabase(database);
    clearTableList(searchTerm);
    search.readOnly = false;
    updateStatus(status, 'Loading tables…');
    tableRequest = ++requestId;
    updateCatalogControls();
    send({ type: 'list-tables', requestId: tableRequest, database });
  }

  function clearTableList(searchTerm = ''): void {
    actions.closeMenu();
    tableRequest = undefined;
    tables = undefined;
    tableCount.hidden = true;
    queryTiming.hidden = true;
    results.hidden = true;
    search.value = searchTerm;
    list.replaceChildren();
    records.clear();
    forward.hidden = true;
  }

  function showRefreshedTime(timestamp: number): void {
    refreshed.set(timestamp);
    summary.hidden = false;
  }

  function receive(reply: TablesReply | DatabaseFavoriteSaved): void {
    if (reply.type === 'database-favorite-saved') {
      databasePicker.setFavorite(reply.database, reply.favorite);
      return;
    }
    if (creation.receive(reply)) return;
    if (actions.receive(reply)) return;

    if (reply.requestId === databaseRequest?.id) {
      const { initialDatabase, refreshTables } = databaseRequest;
      databaseRequest = undefined;
      updateCatalogControls();

      if (reply.type === 'databases-loaded') {
        databasePicker.setDatabases(reply.databases);
        search.disabled = reply.databases.length === 0;
        if (database && reply.databases.includes(database)) {
          if (refreshTables) {
            loadTables(database, search.value);
            if (active === 'catalog') focusCatalog();
          }
          return;
        }

        if (database) {
          database = undefined;
          databasePicker.setSelection('');
          creation.setDatabase(undefined);
          clearTableList();
          search.readOnly = true;
          updateCatalogControls();
        }

        const preferred = reply.databases.includes(initialDatabase) ? initialDatabase
          : reply.databases.length === 1 ? reply.databases[0] : undefined;
        if (preferred) {
          databasePicker.setSelection(preferred);
          loadTables(preferred);
        } else {
          showRefreshedTime(reply.refreshedAt);
          updateStatus(status, reply.databases.length ? 'Select a database to view its tables.' : 'No databases available.');
        }
        if (active === 'catalog') focusCatalog();
      } else if (reply.type === 'tables-error') {
        updateStatus(status, reply.text, true);
      }
      return;
    }
    if (reply.requestId === tableRequest) {
      tableRequest = undefined;
      updateCatalogControls();

      if (reply.type === 'tables-loaded') {
        tables = reply.tables;
        tableCount.textContent = `Total ${NUMBER_FORMAT.format(tables.length)}`;
        tableCount.hidden = false;
        duration.textContent = formatQueryDuration(reply.queryDurationMs);
        queryTiming.hidden = false;
        showRefreshedTime(reply.refreshedAt);
        renderTableList();
      } else if (reply.type === 'tables-error') {
        updateStatus(status, reply.text, true);
      }
      return;
    }
    records.receive(reply);
  }

  /**
   * Highlight the first match and leave focus in the search field.
   */
  function renderTableList(): void {
    if (!tables) return;

    actions.closeMenu();
    const term = search.value.trim().toLocaleLowerCase();
    const matches = rankTableMatches(tables, term);

    list.replaceChildren(...matches.map(table => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn tables-row';
      button.dataset.variant = 'ghost';

      const name = document.createElement('span');
      name.className = 'tables-name';
      const text = document.createElement('span');
      text.textContent = table.name;
      name.append(text);

      if (table.kind === 'view') {
        const kind = document.createElement('span');
        kind.className = 'badge';
        kind.dataset.variant = 'secondary';
        kind.textContent = 'View';
        name.append(kind);
      }

      const count = document.createElement('span');
      count.className = 'tables-count';
      count.textContent = table.rowCount === null ? '—' : NUMBER_FORMAT.format(table.rowCount);

      const size = document.createElement('span');
      size.className = 'tables-count';
      size.textContent = formatSize(table.sizeBytes);

      button.append(name, count, size);
      button.addEventListener('focus', () => selectRow(button));
      button.addEventListener('contextmenu', event => {
        if (!database) return;

        event.preventDefault();
        event.stopPropagation();
        selectRow(button);
        actions.openMenu({ database, table: table.name, kind: table.kind }, button, { x: event.clientX, y: event.clientY });
      });
      button.addEventListener('keydown', event => {
        if (event.key !== 'ArrowRight' || !database || event.isComposing || event.defaultPrevented) return;
        if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;

        event.preventDefault();
        if (!event.repeat) actions.openMenu({ database, table: table.name, kind: table.kind }, button);
      });
      button.addEventListener('click', () => {
        if (!database || !tables) return;

        records.open(database, table.name, tables);
        navigate('records');
      });

      item.append(button);
      return item;
    }));

    if (term) selectRow(list.querySelector('button'));
    results.hidden = matches.length === 0;
    updateStatus(status, matches.length ? '' : term ? 'No matching tables.' : 'No tables in this database.');
  }

  function selectRow(button: HTMLButtonElement | null): void {
    list.querySelector('[data-current]')?.removeAttribute('data-current');
    button?.setAttribute('data-current', '');
  }

  connections.addEventListener('click', () => navigate('connections'));
  diagram.addEventListener('click', () => send({ type: 'open-er-diagram', database }));
  refresh.addEventListener('click', reload);
  forward.addEventListener('click', () => {
    if (records.hasTable()) navigate('records');
  });
  screen.querySelector('#tables-back')?.addEventListener('click', () => navigate('catalog'));
  catalog.addEventListener('keydown', event => {
    if (event.defaultPrevented) return;
    if (!event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.isComposing) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;

    const focused = document.activeElement;
    const controls = catalogControls.filter(control => !control.disabled);
    const inList = list.contains(focused);
    const current = inList ? controls.length : controls.findIndex(control => control === focused);
    if (current === -1 && focused !== connections) return;

    event.preventDefault();
    event.stopPropagation();

    const next = current + (event.key === 'ArrowDown' ? 1 : -1);
    if (next === controls.length && !results.hidden && !results.inert) {
      list.querySelector('button')?.focus();
      return;
    }

    controls[next]?.focus();
  }, { capture: true });
  document.addEventListener('keydown', event => {
    if (!connected || document.querySelector('dialog:modal') || event.isComposing) return;

    if (event.key === 'F4' && active !== 'connections') {
      if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.defaultPrevented) return;

      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;

      if (active === 'catalog') reload();
      else records.reload();
      return;
    }

    if (event.key === 'Escape') {
      const closed = active === 'catalog' ? actions.closeMenu() : active === 'records' && records.closeOpenMenu();
      if (closed) {
        event.preventDefault();
        return;
      }
    }
    if (!event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;

    event.preventDefault();
    if (event.repeat) return;
    if (event.key === 'ArrowLeft') {
      if (active === 'records') navigate('catalog');
      else if (active === 'catalog') navigate('connections');
    } else if (active === 'connections') navigate('catalog');
    else if (active === 'catalog' && !forward.disabled && records.hasTable()) navigate('records');
  });
  search.addEventListener('input', renderTableList);
  search.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;

    event.preventDefault();
    list.querySelector<HTMLButtonElement>('[data-current]')?.click();
  });
  list.addEventListener('keydown', event => {
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.isComposing) return;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

    event.preventDefault();
    const rows = Array.from(list.querySelectorAll('button'));
    const current = rows.findIndex(row => row === document.activeElement);
    const next = current + (event.key === 'ArrowDown' ? 1 : -1);
    rows[next]?.focus();
  });

  return {
    start,
    show: () => navigate('catalog'),
    restoreFocus() {
      if (active === 'catalog') focusCatalog();
      else if (active === 'records') records.focusQuery();
    },
    reset,
    receive,
    copied: records.copied,
    setConnectionTitle: records.setConnectionTitle,
    setEnvironment(environment?: Environment) {
      for (const badge of environmentBadges) renderEnvironmentBadge(badge, environment);
      const readOnly = environment?.readOnly ?? false;
      records.setReadOnly(readOnly);
      creation.setReadOnly(readOnly);
      actions.setReadOnly(readOnly);
    },
  };
}

/**
 * Keep catalog order within each match group. For example, `invoices` leads
 * `invoices_archive`, which leads `events_of_invoices` for the query `invoices`.
 */
function rankTableMatches(tables: readonly TableSummary[], term: string): readonly TableSummary[] {
  if (!term) return tables;

  const exactMatches: TableSummary[] = [];
  const prefixMatches: TableSummary[] = [];
  const otherMatches: TableSummary[] = [];

  for (const table of tables) {
    const name = table.name.toLocaleLowerCase();
    const position = name.indexOf(term);
    if (position < 0) continue;

    if (name === term) exactMatches.push(table);
    else if (position === 0) prefixMatches.push(table);
    else otherMatches.push(table);
  }

  return [...exactMatches, ...prefixMatches, ...otherMatches];
}

function formatSize(bytes: number | null): string {
  if (bytes === null) return '—';
  if (bytes < 1024) return `${NUMBER_FORMAT.format(bytes)} B`;

  const unit = Math.min(Math.floor(Math.log2(bytes) / 10), SIZE_UNITS.length - 1);
  return `${SIZE_FORMAT.format(bytes / 1024 ** unit)} ${SIZE_UNITS[unit]}`;
}
