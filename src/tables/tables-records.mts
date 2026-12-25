/// <reference lib="dom" />

import { initializeRefreshedTime } from '../results/results-refreshed-time.mjs';
import type { PreviewRequest, RecordLoadOptions, RecordMutation, TablePreview, TablesReply, TablesRequest, TableSummary } from './tables-interfaces.js';
import { updateStatus } from './tables-feedback.mjs';
import { formatQueryDuration } from './tables-format.mjs';
import { initializeRecordDialogs } from './tables-record-dialogs.mjs';
import type { createSqlEditor } from './tables-sql-editor.mjs';
import { submitOnCtrlEnter } from './tables-form.mjs';

const NUMBER_FORMAT = new Intl.NumberFormat();

type PendingRequest =
  | ({ id: number; type: 'preview-table'; sql: string } & RecordLoadOptions)
  | { id: number; type: RecordMutation['type'] };

export function initializeRecords(send: (request: TablesRequest) => void, nextRequestId: () => number, copy: (text: string) => void) {
  const screen = document.getElementById('tables-preview')!;
  const title = document.getElementById('tables-preview-title')!;
  const databaseName = document.getElementById('tables-preview-database')!;
  const form = document.querySelector<HTMLFormElement>('#records-query')!;
  const queryField = document.getElementById('records-sql')!;
  const queryError = document.getElementById('records-query-error')!;
  const fallbackQuery = queryField.querySelector('textarea')!;
  const run = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const reset = document.querySelector<HTMLButtonElement>('#records-reset-sql')!;
  const refresh = document.querySelector<HTMLButtonElement>('#records-refresh')!;
  const add = document.querySelector<HTMLButtonElement>('#records-add')!;
  const remove = document.querySelector<HTMLButtonElement>('#records-delete')!;
  const selectedCount = document.getElementById('records-selected-count')!;
  const status = document.getElementById('tables-preview-status')!;
  const rowRestriction = document.getElementById('records-row-restriction')!;
  const summary = document.getElementById('records-summary')!;
  const recordCount = document.getElementById('records-count')!;
  const refreshed = initializeRefreshedTime(document.querySelector<HTMLTimeElement>('#records-refreshed')!);
  const duration = document.getElementById('records-duration')!;
  const grid = document.getElementById('tables-preview-grid')!;
  const columns = document.getElementById('tables-preview-columns')!;
  const rows = document.querySelector<HTMLTableSectionElement>('#tables-preview-rows')!;
  const pagination = document.getElementById('records-pagination')!;
  const first = document.querySelector<HTMLButtonElement>('#records-first')!;
  const previous = document.querySelector<HTMLButtonElement>('#records-previous')!;
  const next = document.querySelector<HTMLButtonElement>('#records-next')!;
  const last = document.querySelector<HTMLButtonElement>('#records-last')!;
  const pageNumber = document.getElementById('records-page')!;

  let target: Pick<PreviewRequest, 'database' | 'table'> | undefined;
  let connectionTitle = '';
  let result: TablePreview | undefined;
  let defaultSql = '';
  let activeSql = '';
  let tableNames: string[] = [];
  let editor: ReturnType<typeof createSqlEditor> | undefined;
  let loadingEditor = false;
  let pending: PendingRequest | undefined;
  let readOnly = false;
  let needsRefresh = false;
  let selectPage: HTMLInputElement | undefined;
  let rowCheckboxes: HTMLInputElement[] = [];

  const dialogs = initializeRecordDialogs(
    copy,
    mutation => {
      if (!result || pending || readOnly || needsRefresh) return false;

      pending = { id: nextRequestId(), type: mutation.type };
      updateControls();
      send({ ...mutation, requestId: pending.id });
      return true;
    },
    () => [connectionTitle, target?.table].filter(Boolean).join(' / '),
    sql => load(0, sql, { mutation: 'confirmed' }),
  );

  function clear(): void {
    refreshed.clear();
    pending = undefined;
    result = undefined;
    needsRefresh = false;
    target = undefined;
    selectPage = undefined;
    rowCheckboxes = [];
    rows.replaceChildren();
    columns.replaceChildren();
    grid.hidden = true;
    summary.hidden = true;
    updateStatus(queryError, '');
    updateStatus(status, '');
    updateStatus(rowRestriction, '');
    dialogs.reset();
    updateControls();
  }

  function focusQuery(): void {
    if (editor) editor.focus();
    else fallbackQuery.focus({ preventScroll: true });
  }

  function setFallbackQuery(value: string): void {
    fallbackQuery.value = value;
    const end = fallbackQuery.value.length;
    fallbackQuery.setSelectionRange(end, end);
  }

  function updateQuerySchema(): void {
    if (!target) return;

    editor?.setSchema(target.database, target.table, tableNames, result?.tableColumns ?? []);
  }

  async function loadQueryEditor(): Promise<void> {
    if (editor || loadingEditor) return;

    loadingEditor = true;
    try {
      const { createSqlEditor } = await import('./tables-sql-editor.mjs');
      const hadFocus = document.activeElement === fallbackQuery;
      editor = createSqlEditor(queryField, fallbackQuery);
      fallbackQuery.hidden = true;
      updateQuerySchema();
      if (hadFocus) focusQuery();
    } catch (error) {
      console.error('Could not load the SQL query editor.', error);
    } finally {
      loadingEditor = false;
    }
  }

  function open(database: string, table: string, tables: TableSummary[]): void {
    clear();
    target = { database, table };
    tableNames = tables.map(({ name }) => name);
    title.textContent = table;
    databaseName.textContent = database;
    add.textContent = `＋ Add to ${table}`;
    defaultSql = 'SELECT * FROM `' + table.replaceAll('`', '``') + '`;';
    activeSql = '';
    if (editor) editor.open(defaultSql);
    else setFallbackQuery(defaultSql);
    updateQuerySchema();
    load(0, activeSql);
  }

  function load(page: PreviewRequest['page'], sql: string, options: RecordLoadOptions = {}): void {
    if (!target || pending) return;

    dialogs.closeMenu();
    pending = { id: nextRequestId(), type: 'preview-table', sql, ...options };
    if (options.mutation) updateStatus(queryError, '');
    updateControls();
    if (!result) updateStatus(status, 'Loading records…');
    send({
      type: 'preview-table', requestId: pending.id, ...target, page, sql, mutation: options.mutation,
    });
  }

  function reload(): void {
    load(result?.page ?? 0, activeSql);
  }

  function updateControls(): void {
    const busy = Boolean(pending);
    const loading = pending?.type === 'preview-table';
    run.disabled = busy;
    run.toggleAttribute('data-loading', loading);
    run.title = loading ? 'Running query…' : 'Run query (Ctrl+Enter)';
    if (editor) editor.setReadOnly(busy);
    else fallbackQuery.readOnly = busy;
    reset.disabled = busy;
    refresh.disabled = busy || !target;
    pagination.hidden = !result;
    first.disabled = previous.disabled = busy || !result?.page;
    next.disabled = last.disabled = busy || !result?.hasNext;
    updateRecordActions();
  }

  function updateRecordActions(): void {
    const blocked = readOnly || needsRefresh || Boolean(pending) || !result;
    const deletionBlocked = blocked || Boolean(result?.rowWriteRestriction);
    const count = rowCheckboxes.filter(checkbox => checkbox.checked).length;

    add.disabled = blocked || Boolean(result?.insertRestriction);
    remove.disabled = deletionBlocked || count === 0;
    if (selectPage) {
      selectPage.disabled = deletionBlocked || !rowCheckboxes.length;
      selectPage.checked = count > 0 && count === rowCheckboxes.length;
      selectPage.indeterminate = count > 0 && count < rowCheckboxes.length;
    }
    for (const checkbox of rowCheckboxes) checkbox.disabled = deletionBlocked;

    const restriction = readOnly ? 'This environment is read-only.' : needsRefresh ? 'Reload the results first.' : '';
    add.title = restriction || result?.insertRestriction || (target ? `Add one record to ${target.table}` : '');
    remove.title = restriction || result?.rowWriteRestriction || 'Delete the selected records on this page';
    selectedCount.hidden = count === 0;
    selectedCount.textContent = `(${count})`;
  }

  /**
   * Reload after saving. Go to the new last page if deleting rows emptied the current page.
   */
  function receive(reply: TablesReply): void {
    if (reply.requestId !== pending?.id) return;

    const request = pending;
    pending = undefined;
    switch (reply.type) {
      case 'table-preview': {
        if (request.type !== 'preview-table') return;

        activeSql = request.sql;
        const previousColumns = result?.tableColumns;
        result = reply;
        needsRefresh = false;
        if (previousColumns?.length !== reply.tableColumns.length ||
            reply.tableColumns.some((name, index) => name !== previousColumns[index])) {
          updateQuerySchema();
        }
        render(reply);
        updateStatus(status, request.notice ?? '');
        updateControls();
        if (request.afterDelete && reply.page > 0 && !reply.rows.length) load('last', activeSql);
        break;
      }
      case 'record-saved':
        needsRefresh = true;
        dialogs.saved();
        load(result?.page ?? 0, activeSql);
        break;
      case 'records-deleted':
        needsRefresh = true;
        dialogs.deleted();
        for (const checkbox of rowCheckboxes) checkbox.checked = false;
        load(result?.page ?? 0, activeSql, { afterDelete: true });
        break;
      case 'record-query-confirmation-required':
        if (request.type !== 'preview-table' || !target) return;

        updateControls();
        updateStatus(status, '');
        if (!screen.hidden) {
          dialogs.openQueryConfirmation(request.sql, reply.operation, connectionTitle || target.database);
        }
        break;
      case 'record-query-executed': {
        needsRefresh = true;
        const notice = `${NUMBER_FORMAT.format(reply.affectedRows)} ${reply.affectedRows === 1 ? 'row' : 'rows'} affected.`;
        load(0, activeSql, { notice });
        break;
      }
      case 'tables-error':
        updateControls();
        if (request.type !== 'preview-table') {
          dialogs.mutationError(request.type, reply.text);
          break;
        }
        if (request.mutation) {
          updateStatus(status, '');
          updateStatus(queryError, reply.text, true);
          break;
        }
        updateStatus(status, request.notice ? `${request.notice} Could not refresh records. ${reply.text}` : reply.text, true);
        break;
    }
  }

  function render(reply: TablePreview): void {
    if (!target) return;

    dialogs.closeMenu();
    const header = document.createElement('tr');
    const pageSelection = createSelectionCell('th', 'Select all records on this page');
    selectPage = pageSelection.checkbox;
    selectPage.addEventListener('change', () => {
      const checked = pageSelection.checkbox.checked;
      for (const checkbox of rowCheckboxes) checkbox.checked = checked;
      updateRecordActions();
    });
    header.append(pageSelection.cell);

    for (const column of reply.columns) {
      const cell = document.createElement('th');
      const name = document.createElement('span');
      name.className = 'record-column-name';
      name.textContent = column.name;
      if (column.primary) {
        const key = document.createElement('span');
        key.className = 'record-column-key';
        key.textContent = '⚿';
        key.title = 'Primary key';
        name.prepend(key);
      }
      const type = document.createElement('small');
      type.textContent = column.type;
      cell.append(name, type);
      header.append(cell);
    }
    columns.replaceChildren(header);

    const wasFocusedOnRow = rows.contains(document.activeElement);
    rowCheckboxes = [];
    rows.replaceChildren(...reply.rows.map((record, index) => {
      const row = document.createElement('tr');
      row.tabIndex = -1;
      const selection = createSelectionCell('td', `Select record ${index + 1}`);
      rowCheckboxes.push(selection.checkbox);
      row.append(selection.cell);

      for (const value of record.cells) {
        const cell = document.createElement('td');
        const content = document.createElement('span');
        content.textContent = value ?? 'NULL';
        if (value === null) cell.setAttribute('data-null', '');
        cell.append(content);
        row.append(cell);
      }
      return row;
    }));
    if (wasFocusedOnRow) focusQuery();

    grid.hidden = !reply.columns.length;
    grid.scrollTop = 0;
    pageNumber.textContent = `Page ${reply.page + 1}`;
    recordCount.textContent = reply.tableTotalRows === null
      ? `Total in ${target.table} unavailable`
      : `Total in ${target.table} · ${NUMBER_FORMAT.format(BigInt(reply.tableTotalRows))}`;

    refreshed.set(reply.refreshedAt);
    duration.textContent = formatQueryDuration(reply.queryDurationMs);

    summary.hidden = false;
    updateStatus(rowRestriction, reply.rowWriteRestriction);
  }

  /**
   * Scroll the focused row into view below the sticky header.
   */
  function focusRecord(row: HTMLTableRowElement): void {
    row.focus({ preventScroll: true });

    const { top, bottom } = row.getBoundingClientRect();
    const gridTop = grid.getBoundingClientRect().top + grid.clientTop;
    const visibleTop = gridTop + columns.offsetHeight;
    const visibleBottom = gridTop + grid.clientHeight;
    grid.scrollTop += top < visibleTop ? top - visibleTop : Math.max(0, bottom - visibleBottom);
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const sql = (editor?.value ?? fallbackQuery.value).trim();
    const isDefault = sql === defaultSql || sql === defaultSql.slice(0, -1);
    load(0, isDefault ? '' : sql, { mutation: 'check' });
  });
  screen.addEventListener('keydown', event => {
    if (!dialogs.modalOpen()) submitOnCtrlEnter(event, form, run);
  });
  screen.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || dialogs.modalOpen()) return;
    if (event.shiftKey || event.altKey || event.metaKey) return;

    const row = event.target;
    const isRecord = row instanceof HTMLTableRowElement && row.parentElement === rows;
    if (event.ctrlKey) {
      if (event.key === 'ArrowDown' && queryField.contains(event.target as Node)) {
        const firstRow = rows.rows.item(0);
        if (!firstRow) return;

        event.preventDefault();
        focusRecord(firstRow);
      } else if (event.key === 'ArrowUp' && isRecord) {
        event.preventDefault();
        focusQuery();
      }
      return;
    }

    if (!isRecord) return;

    if (event.key === 'ArrowRight' && result) {
      event.preventDefault();
      if (!event.repeat) dialogs.openMenu(result, row, Boolean(pending) || needsRefresh);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const step = event.key === 'ArrowUp' ? -1 : 1;
      const nextRow = rows.rows.item(row.sectionRowIndex + step);
      if (nextRow) focusRecord(nextRow);
    }
  });
  reset.addEventListener('click', () => {
    updateStatus(queryError, '');
    if (editor) editor.setValue(defaultSql);
    else setFallbackQuery(defaultSql);
    load(0, '');
  });
  refresh.addEventListener('click', reload);
  first.addEventListener('click', () => load(0, activeSql));
  previous.addEventListener('click', () => {
    if (result?.page) load(result.page - 1, activeSql);
  });
  next.addEventListener('click', () => {
    if (result?.hasNext) load(result.page + 1, activeSql);
  });
  last.addEventListener('click', () => load('last', activeSql));
  add.addEventListener('click', () => {
    if (result && !add.disabled) dialogs.openEditor(result);
  });
  remove.addEventListener('click', () => {
    if (!result || remove.disabled) return;

    const selection = rowCheckboxes.flatMap((checkbox, index) => checkbox.checked ? [index] : []);
    dialogs.openDelete(result, selection);
  });
  rows.addEventListener('change', updateRecordActions);
  rows.addEventListener('click', event => {
    const cell = event.target as Element;
    if (cell.closest('.record-selection')) return;

    const row = cell.closest('tr');
    if (!row || !result || window.getSelection()?.toString()) return;

    dialogs.viewJson(result.rows[row.sectionRowIndex]);
  });
  rows.addEventListener('contextmenu', event => {
    const row = (event.target as Element).closest('tr');
    if (!row || !result) return;

    event.preventDefault();
    event.stopPropagation();
    dialogs.openMenu(result, row, Boolean(pending) || needsRefresh, { x: event.clientX, y: event.clientY });
  });

  return {
    open,
    clear,
    reload,
    receive,
    focusQuery,
    hasTable: () => Boolean(target),
    setVisible(visible: boolean) {
      screen.hidden = !visible;
      refreshed.setVisible(visible);
      if (visible) {
        focusQuery();
        void loadQueryEditor();
      }
      else dialogs.closeMenu();
    },
    setConnectionTitle(title: string) {
      connectionTitle = title;
    },
    setReadOnly(value: boolean) {
      readOnly = value;
      dialogs.setReadOnly(value);
      if (value) {
        for (const checkbox of rowCheckboxes) checkbox.checked = false;
      }
      updateRecordActions();
    },
    closeOpenMenu: dialogs.closeOpenMenu,
    copied: dialogs.copied,
  };
}

function createSelectionCell(tag: 'th' | 'td', title: string) {
  const cell = document.createElement(tag);
  cell.className = 'record-selection';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'record-checkbox';
  checkbox.title = title;
  cell.append(checkbox);
  return { cell, checkbox };
}
