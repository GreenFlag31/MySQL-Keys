/// <reference lib="dom" />

import { renderEnvironmentBadge } from '../environments/environment-badge.mjs';
import { updateStatus } from '../tables/tables-feedback.mjs';
import type { ConnectionImportReply, ConnectionImportRequest, ConnectionImportRow } from './connection-import-interfaces.js';

export function initializeConnectionImport(
  trigger: HTMLButtonElement,
  send: (request: ConnectionImportRequest) => void,
) {
  const dialog = document.querySelector<HTMLDialogElement>('#connection-import')!;
  const form = dialog.querySelector('form')!;
  const source = form.querySelector<HTMLSelectElement>('#connection-import-source')!;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const cancel = form.querySelector<HTMLButtonElement>('#connection-import-cancel')!;
  const summary = form.querySelector<HTMLElement>('#connection-import-summary')!;
  const feedback = form.querySelector<HTMLElement>('#connection-import-feedback')!;
  const results = form.querySelector<HTMLElement>('#connection-import-results')!;
  const table = results.querySelector<HTMLElement>('.connection-import-table')!;
  const body = table.querySelector('tbody')!;
  const defaultEnvironment = results.querySelector('#connection-import-default-environment')!;
  const removeTemplate = form.querySelector<HTMLTemplateElement>('#connection-import-remove-template')!;

  const selection = new Map<string, HTMLTableRowElement>();
  let previewed = false;
  let busy = false;

  function updateControls(): void {
    const count = selection.size;
    results.hidden = count === 0;
    submit.textContent = previewed ? `Import ${count} connection${count === 1 ? '' : 's'}` : 'Import';
    submit.disabled = busy || (previewed && count === 0);
    cancel.disabled = busy;
    source.disabled = busy || previewed;

    for (const button of body.querySelectorAll('button')) button.disabled = busy;
  }

  function removeRow(id: string): void {
    selection.get(id)?.remove();
    selection.delete(id);
  }

  function showRow({ id, label, host, port, user, database, environment }: ConnectionImportRow): void {
    const row = body.insertRow();
    row.insertCell().textContent = label;

    const server = row.insertCell();
    server.className = 'connection-import-server';
    const hostLabel = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
    const portLabel = document.createElement('span');
    portLabel.className = 'connection-import-port';
    portLabel.textContent = `:${port}`;
    server.append(hostLabel, document.createElement('wbr'), portLabel);

    row.insertCell().textContent = user;
    row.insertCell().textContent = database || '—';

    const badge = document.createElement('span');
    badge.className = 'badge environment-badge';
    renderEnvironmentBadge(badge, environment);
    row.insertCell().append(badge);

    const remove = removeTemplate.content.firstElementChild!.cloneNode(true) as HTMLButtonElement;
    remove.title = `Remove ${label} from this import`;
    remove.addEventListener('click', () => {
      removeRow(id);
      updateControls();
      if (!selection.size) updateStatus(feedback, 'No connections selected.');
    });

    row.insertCell().append(remove);
    selection.set(id, row);
  }

  trigger.addEventListener('click', () => {
    previewed = false;
    busy = false;
    selection.clear();
    body.replaceChildren();
    updateStatus(summary, '');
    updateStatus(feedback, '');
    updateControls();
    dialog.showModal();
  });

  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (busy) event.preventDefault();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (submit.disabled) return;

    busy = true;
    updateControls();
    if (previewed) {
      updateStatus(feedback, 'Importing connections…');
      send({ type: 'import-connections', ids: [...selection.keys()] });
      return;
    }

    updateStatus(feedback, 'Looking for saved connections…');
    send({ type: 'preview-connection-import', source: source.value });
  });

  return function receive(reply: ConnectionImportReply): void {
    busy = false;
    switch (reply.type) {
      case 'connection-import-preview': {
        previewed = Boolean(reply.rows.length);
        defaultEnvironment.textContent = reply.defaultEnvironmentName;
        for (const row of reply.rows) showRow(row);

        const summaryParts = [];
        if (reply.alreadySaved) {
          summaryParts.push(reply.alreadySaved === 1
            ? '1 connection already exists in MySQL Keys and was left out of this list.'
            : `${reply.alreadySaved} connections already exist in MySQL Keys and were left out of this list.`);
        }
        if (reply.unsupported) summaryParts.push(`${reply.unsupported} could not be imported because their settings are unsupported or incomplete.`);
        updateStatus(summary, summaryParts.join(' '));
        updateStatus(feedback, previewed ? '' : 'No new MySQL connections found.');
        break;
      }
      case 'connections-imported':
        for (const { id } of reply.connections) removeRow(id);
        if (reply.failed) {
          updateStatus(feedback, `Could not import ${reply.failed} connection${reply.failed === 1 ? '' : 's'}.`, true);
        } else {
          dialog.close();
        }
        break;
      case 'connection-import-error':
        updateStatus(feedback, reply.text, true);
        break;
    }
    updateControls();
    if (reply.type === 'connection-import-preview' && previewed && dialog.open) {
      table.focus({ preventScroll: true });
    }
  };
}
