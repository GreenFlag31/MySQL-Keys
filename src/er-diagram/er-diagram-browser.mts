/// <reference lib="dom" />

import { initializeRefreshedTime } from '../results/results-refreshed-time.mjs';
import { initializeDatabasePicker } from '../tables/tables-databases.mjs';
import { updateStatus } from '../tables/tables-feedback.mjs';
import type { ErDiagramReply, ErDiagramRequest } from './er-diagram-interfaces.js';
import { initializeRelationshipsDialog } from './er-diagram-relationships-dialog.mjs';
import { renderErDiagram } from './er-diagram-render.mjs';

declare function acquireVsCodeApi(): { postMessage(message: ErDiagramRequest): void };

const vscode = acquireVsCodeApi();
const status = document.getElementById('er-status')!;
const summary = document.getElementById('er-summary')!;
const count = document.getElementById('er-count')!;
const legend = document.getElementById('er-legend')!;
const viewport = document.getElementById('er-viewport')!;
const relationshipsDialog = document.querySelector<HTMLDialogElement>('#er-relationships')!;
const relationships = initializeRelationshipsDialog(relationshipsDialog);
const refresh = document.querySelector<HTMLButtonElement>('#er-refresh')!;
const refreshed = initializeRefreshedTime(document.querySelector<HTMLTimeElement>('#er-refreshed')!);
const numberFormat = new Intl.NumberFormat();

let databases: string[] = [];
let database = '';
let displayedDatabase = '';
let requestId = 0;
let pending: number | undefined;
let focusWhenDatabasesLoad = false;

const picker = initializeDatabasePicker(
  document.getElementById('er-database-picker')!,
  selected => {
    if (selected !== database) loadDiagram(selected);
  },
);

function focusDatabase(): void {
  if (picker.input.disabled || picker.input.value !== '' || relationshipsDialog.open) return;

  picker.input.focus({ preventScroll: true });
}

function beginRequest(message: string): number {
  pending = ++requestId;
  refresh.disabled = true;
  relationships.close();
  viewport.hidden = summary.hidden = legend.hidden = true;
  refreshed.clear();
  updateStatus(status, message);
  return pending;
}

function loadDatabases(): void {
  picker.close();
  picker.input.disabled = true;
  vscode.postMessage({ type: 'list-databases', requestId: beginRequest('Loading databases…') });
}

function loadDiagram(selected: string): void {
  database = selected;
  vscode.postMessage({ type: 'load-er-diagram', database, requestId: beginRequest('Loading diagram…') });
}

function plural(count: number, label: string): string {
  return `${numberFormat.format(count)} ${label}${count === 1 ? '' : 's'}`;
}

window.addEventListener('message', ({ data: reply }: MessageEvent<ErDiagramReply>) => {
  if (reply.type === 'er-diagram-opened') {
    database = reply.database;
    focusWhenDatabasesLoad = true;
    picker.setDatabases(databases, reply.favoriteDatabases);
    picker.setSelection(database);
    loadDatabases();
    return;
  }
  if (reply.type === 'focus-database') {
    if (picker.input.disabled) focusWhenDatabasesLoad = true;
    else focusDatabase();
    return;
  }
  if (reply.type === 'database-favorite-saved') {
    picker.setFavorite(reply.database, reply.favorite);
    return;
  }
  if (reply.requestId !== pending) return;

  pending = undefined;
  refresh.disabled = false;
  if (reply.type === 'databases-loaded') {
    databases = reply.databases;
    picker.setDatabases(databases);
    const selected = databases.includes(database) ? database : databases.length === 1 ? databases[0] : '';
    picker.setSelection(selected);
    if (focusWhenDatabasesLoad && reply.panelActive) focusDatabase();
    focusWhenDatabasesLoad = false;

    if (selected) {
      loadDiagram(selected);
    } else {
      database = '';
      updateStatus(status, databases.length ? 'Select a database to view its diagram.' : 'No databases available.');
    }
    return;
  }
  if (reply.type === 'tables-error') {
    picker.input.disabled = databases.length === 0;
    updateStatus(status, reply.text, true);
    return;
  }
  if (!reply.tables.length) {
    updateStatus(status, 'No tables in this database.');
    return;
  }

  const links = renderErDiagram(viewport, database, reply.tables, relationships.show);
  updateStatus(status, '');
  count.textContent = `${plural(reply.tables.length, 'table')} · ${plural(links, 'relationship')}`;
  refreshed.set(reply.refreshedAt);
  viewport.hidden = summary.hidden = legend.hidden = false;
  if (displayedDatabase !== database) viewport.scrollTo(0, 0);
  displayedDatabase = database;
});

refresh.addEventListener('click', loadDatabases);
document.addEventListener('keydown', event => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  if (!event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
  if (event.defaultPrevented || event.isComposing || viewport.hidden || relationshipsDialog.open) return;

  const cards = [...viewport.querySelectorAll<HTMLElement>('.er-card')];
  const current = cards.findIndex(card => card === document.activeElement);
  const movingUp = event.key === 'ArrowUp';
  if (movingUp && current === -1) return;

  event.preventDefault();
  event.stopPropagation();

  if (movingUp && current === 0) {
    picker.input.focus({ preventScroll: true });
    return;
  }

  const next = cards[current + (movingUp ? -1 : 1)];
  if (!next) return;

  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: 'start', inline: 'nearest' });
}, { capture: true });
document.addEventListener('keydown', event => {
  if (event.key !== 'F4' || event.defaultPrevented || event.isComposing) return;
  if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;

  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) refresh.click();
});

refreshed.setVisible(true);
vscode.postMessage({ type: 'initialize-er-diagram' });
