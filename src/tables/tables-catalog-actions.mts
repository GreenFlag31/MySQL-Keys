/// <reference lib="dom" />

import { initializeContextMenu } from '../action-menu/context-menu.mjs';
import type { CatalogActionRequest, CatalogTable, TableForeignKey, TableMetadata, TableMetadataColumn, TablesReply } from './tables-interfaces.js';
import { updateStatus } from './tables-feedback.mjs';
import { submitOnCtrlEnter } from './tables-form.mjs';

export function initializeCatalogActions(
  send: (request: CatalogActionRequest) => void,
  nextRequestId: () => number,
  refresh: () => void,
) {
  const menu = document.getElementById('tables-context-menu')!;
  const showMenu = initializeContextMenu(menu);
  const remove = menu.querySelector<HTMLButtonElement>('#tables-delete')!;
  const metadataDialog = document.querySelector<HTMLDialogElement>('#tables-metadata')!;
  const metadataTarget = document.getElementById('tables-metadata-target')!;
  const metadataKind = document.getElementById('tables-metadata-kind')!;
  const metadataDatabase = document.getElementById('tables-metadata-database')!;
  const metadataStatus = document.getElementById('tables-metadata-status')!;
  const metadataContent = document.getElementById('tables-metadata-content')!;
  const metadataSummary = document.getElementById('tables-metadata-summary')!;
  const metadataEngine = document.getElementById('tables-metadata-engine')!;
  const metadataCollation = document.getElementById('tables-metadata-collation')!;
  const columns = document.getElementById('tables-metadata-columns')!;
  const indexes = document.getElementById('tables-metadata-indexes')!;
  const foreignKeys = document.getElementById('tables-metadata-keys')!;
  const deleteDialog = document.querySelector<HTMLDialogElement>('#tables-delete-dialog')!;
  const deleteForm = deleteDialog.querySelector('form')!;
  const deleteTitle = document.getElementById('tables-delete-title')!;
  const deleteTarget = document.getElementById('tables-delete-target')!;
  const deleteMessage = document.getElementById('tables-delete-message')!;
  const deleteStatus = document.getElementById('tables-delete-status')!;
  const cancel = deleteForm.querySelector<HTMLButtonElement>('#tables-delete-cancel')!;
  const confirm = deleteForm.querySelector<HTMLButtonElement>('#tables-delete-confirm')!;

  let readOnly = false;
  let selection: { target: CatalogTable; row: HTMLButtonElement } | undefined;
  let targetToDelete: CatalogTable | undefined;
  let metadataRequest: number | undefined;
  let deleteRequest: number | undefined;

  function closeMenu(): boolean {
    if (!selection) return false;

    const focused = menu.contains(document.activeElement);
    const { row } = selection;
    selection = undefined;
    if (menu.matches(':popover-open')) menu.hidePopover();
    if (focused) row.focus({ preventScroll: true });
    return true;
  }

  function openMenu(target: CatalogTable, row: HTMLButtonElement, pointer?: { x: number; y: number }): void {
    selection = { target, row };
    remove.disabled = readOnly;
    remove.title = readOnly ? 'This environment is read-only.' : '';
    const bounds = row.getBoundingClientRect();
    showMenu(pointer?.x ?? bounds.left, pointer?.y ?? bounds.bottom, !pointer);
  }

  function renderMetadata(metadata: TableMetadata): void {
    const { engine, collation } = metadata;
    metadataEngine.textContent = engine ?? '';
    metadataEngine.parentElement!.hidden = !engine;
    metadataCollation.textContent = collation ?? '';
    metadataCollation.parentElement!.hidden = !collation;
    metadataSummary.hidden = !engine && !collation;

    renderRows(columns, metadata.columns.map(column => [
      metadataName(column.name, column.primary),
      column.type,
      column.nullable ? 'Yes' : 'No',
      column.defaultValue === null ? '—' : column.defaultValue || "''",
      columnDetails(column),
    ]));
    renderRows(indexes, metadata.indexes.map(index => [
      metadataName(index.name, index.name === 'PRIMARY'),
      index.type,
      index.unique ? 'Yes' : 'No',
      index.parts.join(', '),
    ]));
    renderRows(foreignKeys, metadata.foreignKeys.map(key => [
      key.name,
      key.columns.join(', '),
      foreignKeyReference(key),
    ]));
    metadataContent.hidden = false;
  }

  function setDeleting(deleting: boolean): void {
    confirm.disabled = deleting || readOnly;
    cancel.disabled = deleting;
  }

  document.addEventListener('pointerdown', event => {
    if (selection && !menu.contains(event.target as Node)) closeMenu();
  });
  window.addEventListener('scroll', closeMenu, { capture: true });
  window.addEventListener('resize', closeMenu);
  menu.querySelector('#tables-view-metadata')!.addEventListener('click', () => {
    if (!selection) return;

    const { target: { database, table, kind }, row } = selection;
    closeMenu();
    row.focus({ preventScroll: true });
    metadataTarget.textContent = table;
    metadataKind.textContent = kind === 'view' ? 'View metadata' : 'Table metadata';
    metadataDatabase.textContent = database;
    metadataContent.hidden = true;
    updateStatus(metadataStatus, 'Loading metadata…');
    metadataDialog.showModal();
    metadataRequest = nextRequestId();
    send({ type: 'table-metadata', requestId: metadataRequest, database, table });
  });
  document.getElementById('tables-metadata-close')!.addEventListener('click', () => metadataDialog.close());
  remove.addEventListener('click', () => {
    if (!selection || readOnly) return;

    const { target, row } = selection;
    closeMenu();
    row.focus({ preventScroll: true });
    targetToDelete = target;
    deleteTitle.textContent = target.kind === 'view' ? 'Delete view' : 'Delete table';
    deleteTarget.textContent = displayTable(target.database, target.table);
    deleteMessage.textContent = target.kind === 'view'
      ? 'Permanently delete this view?'
      : 'Permanently delete this table and all its data?';
    setDeleting(false);
    updateStatus(deleteStatus, '');
    deleteDialog.showModal();
  });
  cancel.addEventListener('click', () => deleteDialog.close());
  deleteDialog.addEventListener('cancel', event => {
    if (deleteRequest !== undefined) event.preventDefault();
  });
  deleteForm.addEventListener('keydown', event => submitOnCtrlEnter(event, deleteForm, confirm));
  deleteForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!deleteDialog.open || confirm.disabled || !targetToDelete) return;

    deleteRequest = nextRequestId();
    setDeleting(true);
    updateStatus(deleteStatus, 'Deleting…');
    send({ type: 'delete-table', requestId: deleteRequest, ...targetToDelete });
  });

  return {
    openMenu,
    closeMenu,
    setReadOnly(value: boolean) {
      if (value === readOnly) return;

      readOnly = value;
      closeMenu();
      const deleting = deleteRequest !== undefined;
      if (readOnly && !deleting) deleteDialog.close();
      setDeleting(deleting);
    },
    reset() {
      closeMenu();
      metadataRequest = undefined;
      deleteRequest = undefined;
      targetToDelete = undefined;
      metadataDialog.close();
      deleteDialog.close();
      setDeleting(false);
    },
    receive(reply: TablesReply): boolean {
      if (reply.requestId === metadataRequest) {
        metadataRequest = undefined;
        if (!metadataDialog.open) return true;

        if (reply.type === 'table-metadata-loaded') {
          renderMetadata(reply.metadata);
          updateStatus(metadataStatus, '');
        } else if (reply.type === 'tables-error') {
          updateStatus(metadataStatus, reply.text, true);
        }
        return true;
      }

      if (reply.requestId !== deleteRequest) return false;

      deleteRequest = undefined;
      setDeleting(false);
      if (reply.type === 'table-deleted') {
        deleteDialog.close();
        refresh();
      } else if (reply.type === 'tables-error') {
        updateStatus(deleteStatus, reply.text, true);
        cancel.focus({ preventScroll: true });
      }
      return true;
    },
  };
}

function metadataName(name: string, emphasized: boolean): string | HTMLElement {
  if (!emphasized) return name;

  const label = document.createElement('strong');
  label.textContent = name;
  return label;
}

function columnDetails(column: TableMetadataColumn): string | HTMLElement {
  if (!column.primary) return column.extra || '—';

  const details = document.createElement('span');
  details.className = 'tables-metadata-details';
  const key = document.createElement('span');
  key.className = 'tables-metadata-primary';
  key.textContent = 'Primary key';
  details.append(key, column.extra);
  return details;
}

function foreignKeyReference(key: TableForeignKey): DocumentFragment {
  const reference = document.createDocumentFragment();
  const table = document.createElement('span');
  table.className = 'tables-metadata-referenced-table';
  table.textContent = displayIdentifier(key.referencedTable);
  reference.append(`${displayIdentifier(key.referencedDatabase)}.`, table, ` (${key.referencedColumns.join(', ')})`);
  return reference;
}

function renderRows(section: HTMLElement, rows: (string | Node)[][]): void {
  section.hidden = rows.length === 0;
  section.querySelector('tbody')!.replaceChildren(...rows.map(values => {
    const row = document.createElement('tr');
    for (const value of values) row.insertCell().append(value);
    return row;
  }));
}

function displayTable(database: string, table: string): string {
  return `${displayIdentifier(database)}.${displayIdentifier(table)}`;
}

function displayIdentifier(identifier: string): string {
  return '`' + identifier.replaceAll('`', '``') + '`';
}
