/// <reference lib="dom" />

import type { ConnectionSidebarReply, ConnectionSidebarRequest } from './connection-interfaces.js';

declare function acquireVsCodeApi(): { postMessage(message: ConnectionSidebarRequest): void };

const vscode = acquireVsCodeApi();
const open = document.querySelector<HTMLButtonElement>('#open-connection')!;
const status = document.getElementById('sidebar-connections-status')!;
const list = document.getElementById('sidebar-connections-list')!;
const template = document.querySelector<HTMLTemplateElement>('#sidebar-connection')!;

if (navigator.platform.startsWith('Mac')) {
  document.querySelector('.sidebar-shortcut kbd')!.textContent = 'Cmd';
}

open.addEventListener('click', () => vscode.postMessage({ type: 'open-connection' }));

window.addEventListener('message', ({ data }: MessageEvent<ConnectionSidebarReply>) => {
  if ('error' in data) {
    list.replaceChildren();
    status.hidden = false;
    status.textContent = 'Could not load connections.';
    return;
  }

  const items = data.connections.map(({ id, label, environment }) => {
    const item = template.content.cloneNode(true) as DocumentFragment;
    const button = item.querySelector('button')!;
    const name = item.querySelector<HTMLElement>('.sidebar-profile-name')!;
    const environmentBadge = item.querySelector<HTMLElement>('.sidebar-environment')!;
    const environmentName = item.querySelector<HTMLElement>('.sidebar-environment-name')!;

    name.textContent = label;
    name.title = label;
    environmentBadge.dataset.environmentColor = environment.color;
    environmentName.textContent = environment.name;
    environmentName.title = environment.name;
    button.addEventListener('click', () => vscode.postMessage({ type: 'connect-saved', id }));
    return item;
  });

  list.replaceChildren(...items);
  status.hidden = items.length > 0;
  status.textContent = 'No recent connections yet.';
});

vscode.postMessage({ type: 'load-sidebar-connections' });
