/// <reference lib="dom" />

import { initializeContextMenu } from '../action-menu/context-menu.mjs';
import type { ConnectionSidebarReply, ConnectionSidebarRequest } from './connection-interfaces.js';

declare function acquireVsCodeApi(): { postMessage(message: ConnectionSidebarRequest): void };

const vscode = acquireVsCodeApi();
const open = document.querySelector<HTMLButtonElement>('#open-connection')!;
const status = document.getElementById('sidebar-connections-status')!;
const list = document.getElementById('sidebar-connections-list')!;
const template = document.querySelector<HTMLTemplateElement>('#sidebar-connection')!;
const menu = document.getElementById('sidebar-connection-menu')!;
const showMenu = initializeContextMenu(menu);
let menuProfileId: string | undefined;

if (navigator.platform.startsWith('Mac')) {
  document.querySelector('#sidebar-command-palette-shortcut kbd')!.textContent = 'Cmd';
}

/**
 * Give the sidebar a starting point when VS Code focuses its webview.
 */
function focusOpenConnection(): void {
  if (document.activeElement === document.body) open.focus();
}

window.addEventListener('focus', focusOpenConnection);
if (document.hasFocus()) focusOpenConnection();

open.addEventListener('click', () => vscode.postMessage({ type: 'open-connection' }));

for (const [buttonId, type] of [
  ['sidebar-connect', 'connect-saved'],
  ['sidebar-edit', 'edit'],
  ['sidebar-delete', 'delete'],
] as const) {
  document.getElementById(buttonId)!.addEventListener('click', () => {
    if (!menuProfileId) return;

    menu.hidePopover();
    vscode.postMessage({ type, id: menuProfileId });
  });
}

document.addEventListener('keydown', event => {
  if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
  if (event.defaultPrevented || event.isComposing) return;
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;

  const controls = [open, ...list.querySelectorAll<HTMLButtonElement>('.sidebar-profile')];
  const focused = document.activeElement;
  const current = controls.findIndex(control => control === focused);
  if (current < 0 && focused !== document.body) return;

  event.preventDefault();
  event.stopPropagation();

  const step = event.key === 'ArrowDown' ? 1 : -1;
  const next = current < 0 ? open : controls[current + step];
  next?.focus();
});

window.addEventListener('message', ({ data }: MessageEvent<ConnectionSidebarReply>) => {
  menu.hidePopover();
  menuProfileId = undefined;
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
    button.addEventListener('contextmenu', event => {
      event.preventDefault();
      menuProfileId = id;
      button.focus({ preventScroll: true });
      showMenu(event.clientX, event.clientY, true);
    });
    return item;
  });

  list.replaceChildren(...items);
  status.hidden = items.length > 0;
  status.textContent = 'No recent connections yet.';
});

vscode.postMessage({ type: 'load-sidebar-connections' });
