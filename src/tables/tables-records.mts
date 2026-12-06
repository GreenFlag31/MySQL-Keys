/// <reference lib="dom" />

import type { PreviewRequest, TablePreview, TablesReply, TablesRequest } from './tables-interfaces.js';
import { updateStatus } from './tables-feedback.mjs';
import { initializeRecordDialogs } from './tables-record-dialogs.mjs';

const numberFormat = new Intl.NumberFormat();
const millisecondsFormat = new Intl.NumberFormat(undefined, {
  style: 'unit', unit: 'millisecond', unitDisplay: 'short', maximumFractionDigits: 1,
});
const secondsFormat = new Intl.NumberFormat(undefined, {
  style: 'unit', unit: 'second', unitDisplay: 'short', maximumFractionDigits: 2,
});

export function initializeRecords(send: (request: TablesRequest) => void, nextRequestId: () => number, copy: (text: string) => void) {
  const screen = document.getElementById('tables-preview')!;
  const title = document.getElementById('tables-preview-title')!;
  const databaseName = document.getElementById('tables-preview-database')!;
  const form = document.querySelector<HTMLFormElement>('#records-query')!;
  const query = document.querySelector<HTMLTextAreaElement>('#records-sql')!;
  const run = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const reset = document.querySelector<HTMLButtonElement>('#records-reset-sql')!;
  const status = document.getElementById('tables-preview-status')!;
  const summary = document.getElementById('records-summary')!;
  const recordCount = document.getElementById('records-count')!;
  const refreshed = document.querySelector<HTMLTimeElement>('#records-refreshed')!;
  const duration = document.getElementById('records-duration')!;
  const grid = document.getElementById('tables-preview-grid')!;
  const columns = document.getElementById('tables-preview-columns')!;
  const rows = document.getElementById('tables-preview-rows')!;
  const pagination = document.getElementById('records-pagination')!;
  const first = document.querySelector<HTMLButtonElement>('#records-first')!;
  const previous = document.querySelector<HTMLButtonElement>('#records-previous')!;
  const next = document.querySelector<HTMLButtonElement>('#records-next')!;
  const last = document.querySelector<HTMLButtonElement>('#records-last')!;
  const pageNumber = document.getElementById('records-page')!;

  let target: Pick<PreviewRequest, 'database' | 'table'> | undefined;
  let result: TablePreview | undefined;
  let defaultSql = '';
  let activeSql = '';
  let pending: { id: number; sql?: string } | undefined;

  const dialogs = initializeRecordDialogs(copy, (row, changes) => {
    if (!result || pending) return;

    pending = { id: nextRequestId() };
    updateControls();
    send({ type: 'edit-record', requestId: pending.id, previewId: result.requestId, row, changes });
  });

  function clear(): void {
    pending = undefined;
    result = undefined;
    target = undefined;
    rows.replaceChildren();
    columns.replaceChildren();
    grid.hidden = true;
    summary.hidden = true;
    updateStatus(status, '');
    dialogs.reset();
    updateControls();
  }

  function open(database: string, table: string): void {
    clear();
    target = { database, table };
    title.textContent = table;
    databaseName.textContent = database;
    defaultSql = 'SELECT * FROM `' + table.replaceAll('`', '``') + '`;';
    activeSql = '';
    query.value = defaultSql;
    load(0, activeSql);
  }

  function load(page: PreviewRequest['page'], sql: string): void {
    if (!target || pending) return;

    dialogs.closeMenu();
    pending = { id: nextRequestId(), sql };
    updateControls();
    if (!result) updateStatus(status, 'Loading records…');
    send({
      type: 'preview-table', requestId: pending.id, ...target, page, sql,
    });
  }

  function updateControls(): void {
    const busy = Boolean(pending);
    const loading = pending?.sql !== undefined;
    run.disabled = busy;
    run.toggleAttribute('data-loading', loading);
    run.title = loading ? 'Loading records…' : 'Run SELECT (Ctrl+Enter)';
    query.readOnly = busy;
    reset.disabled = busy;
    pagination.hidden = !result;
    first.disabled = previous.disabled = busy || !result?.page;
    next.disabled = last.disabled = busy || !result?.hasNext;
  }

  function receive(reply: TablesReply): void {
    if (reply.requestId !== pending?.id) return;

    const sql = pending.sql;
    pending = undefined;
    updateControls();
    switch (reply.type) {
      case 'table-preview':
        activeSql = sql ?? '';
        result = reply;
        render(reply);
        updateControls();
        break;
      case 'record-saved':
        dialogs.saved();
        load(result?.page ?? 0, activeSql);
        break;
      case 'tables-error':
        if (sql === undefined) dialogs.saveError(reply.text);
        else updateStatus(status, reply.text, true);
        break;
    }
  }

  function render(reply: TablePreview): void {
    const header = document.createElement('tr');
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

    rows.replaceChildren(...reply.rows.map(record => {
      const row = document.createElement('tr');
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

    grid.hidden = !reply.columns.length;
    grid.scrollTop = 0;
    pageNumber.textContent = `Page ${reply.page + 1}`;
    recordCount.textContent = formatRecordCount(reply.rows.length, reply.totalRows);

    const refreshedAt = new Date(reply.refreshedAt);
    refreshed.dateTime = refreshedAt.toISOString();
    refreshed.title = refreshedAt.toLocaleString();
    refreshed.textContent = `Updated ${refreshedAt.toLocaleTimeString()}`;
    duration.textContent = reply.queryDurationMs < 1_000
      ? millisecondsFormat.format(reply.queryDurationMs)
      : secondsFormat.format(reply.queryDurationMs / 1_000);

    summary.hidden = false;
    updateStatus(status, '');
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const sql = query.value.trim();
    const isDefault = sql === defaultSql || sql === defaultSql.slice(0, -1);
    load(0, isDefault ? '' : sql);
  });
  screen.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || dialogs.modalOpen()) return;
    if (event.shiftKey || event.altKey || event.metaKey) return;
    if (!event.ctrlKey && event.target !== query) return;

    event.preventDefault();
    if (!event.repeat && !run.disabled) form.requestSubmit();
  });
  reset.addEventListener('click', () => {
    query.value = defaultSql;
    load(0, '');
  });
  first.addEventListener('click', () => load(0, activeSql));
  previous.addEventListener('click', () => {
    if (result?.page) load(result.page - 1, activeSql);
  });
  next.addEventListener('click', () => {
    if (result?.hasNext) load(result.page + 1, activeSql);
  });
  last.addEventListener('click', () => load('last', activeSql));
  rows.addEventListener('click', event => {
    const row = (event.target as Element).closest('tr');
    if (!row || !result || window.getSelection()?.toString()) return;

    dialogs.viewJson(result.rows[row.sectionRowIndex]);
  });
  rows.addEventListener('contextmenu', event => {
    const row = (event.target as Element).closest('tr');
    if (row && result) dialogs.openMenu(event, result, row.sectionRowIndex, Boolean(pending));
  });

  return {
    open,
    clear,
    receive,
    hasTable: () => Boolean(target),
    setVisible(visible: boolean) {
      screen.hidden = !visible;
      if (visible) query.focus({ preventScroll: true });
      else dialogs.closeMenu();
    },
    modalOpen: dialogs.modalOpen,
    closeOpenMenu: dialogs.closeOpenMenu,
    copied: dialogs.copied,
  };
}

function formatRecordCount(visibleRows: number, totalRows: string | null): string {
  const visible = numberFormat.format(visibleRows);
  if (totalRows === null) {
    return `${visible} ${visibleRows === 1 ? 'record' : 'records'} on this page · Total unavailable`;
  }

  const total = BigInt(totalRows);
  const formattedTotal = numberFormat.format(total);
  const count = total === BigInt(visibleRows) ? formattedTotal : `${visible} of ${formattedTotal}`;
  return `${count} ${total === 1n ? 'record' : 'records'}`;
}
