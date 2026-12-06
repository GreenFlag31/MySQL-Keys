/// <reference lib="dom" />

import type { PreviewRequest, TablePreview, TablesReply, TablesRequest } from './tables-interfaces.js';
import { updateStatus } from './tables-feedback.mjs';
import { initializeRecordDialogs } from './tables-record-dialogs.mjs';

export function initializeRecords(send: (request: TablesRequest) => void, nextRequestId: () => number, copy: (text: string) => void) {
  const screen = document.getElementById('tables-preview')!;
  const title = document.getElementById('tables-preview-title')!;
  const databaseName = document.getElementById('tables-preview-database')!;
  const form = document.querySelector<HTMLFormElement>('#records-query')!;
  const query = document.querySelector<HTMLTextAreaElement>('#records-sql')!;
  const run = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const reset = document.querySelector<HTMLButtonElement>('#records-reset-sql')!;
  const status = document.getElementById('tables-preview-status')!;
  const grid = document.getElementById('tables-preview-grid')!;
  const columns = document.getElementById('tables-preview-columns')!;
  const rows = document.getElementById('tables-preview-rows')!;
  const pagination = document.getElementById('records-pagination')!;
  const previous = document.querySelector<HTMLButtonElement>('#records-previous')!;
  const next = document.querySelector<HTMLButtonElement>('#records-next')!;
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
    dialogs.reset();
    updateControls();
  }

  function open(database: string, table: string): void {
    clear();
    target = { database, table };
    title.textContent = table;
    databaseName.textContent = database;
    defaultSql = 'SELECT * FROM `' + table.replaceAll('`', '``') + '`';
    activeSql = '';
    query.value = defaultSql;
    load(0, activeSql);
  }

  function load(page: number, sql: string): void {
    if (!target || pending) return;

    dialogs.closeMenu();
    pending = { id: nextRequestId(), sql };
    updateControls();
    updateStatus(status, 'Loading records…');
    send({
      type: 'preview-table', requestId: pending.id, ...target, page, sql,
    });
  }

  function updateControls(): void {
    run.disabled = Boolean(pending);
    query.readOnly = Boolean(pending);
    reset.disabled = Boolean(pending);
    pagination.hidden = !result;
    previous.disabled = Boolean(pending) || !result?.page;
    next.disabled = Boolean(pending) || !result?.hasNext;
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
    const count = reply.rows.length;
    updateStatus(status, count ? `${count} ${count === 1 ? 'record' : 'records'}` : 'No records on this page.');
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const sql = query.value.trim();
    load(0, sql === defaultSql ? '' : sql);
  });
  query.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;

    event.preventDefault();
    if (!run.disabled) form.requestSubmit();
  });
  reset.addEventListener('click', () => {
    query.value = defaultSql;
    load(0, '');
  });
  previous.addEventListener('click', () => {
    if (result?.page) load(result.page - 1, activeSql);
  });
  next.addEventListener('click', () => {
    if (result?.hasNext) load(result.page + 1, activeSql);
  });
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
