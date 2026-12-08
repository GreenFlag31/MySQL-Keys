/// <reference lib="dom" />

import type { SavedConnection } from './connection-interfaces.js';
import type { Environment } from '../environments/environment-interfaces.js';

export function createConnectionCard(
  profile: SavedConnection,
  environment: Environment,
  active: boolean,
  actions: {
    open: (profile: SavedConnection) => void;
    edit: (profile: SavedConnection) => void;
    disconnect: () => void;
    remove: (profile: SavedConnection) => void;
  },
): HTMLLIElement {
  const card = document.createElement('li');
  card.className = 'card saved-connection';
  card.dataset.active = String(active);

  const heading = document.createElement('span');
  heading.className = 'saved-connection-heading';

  const identity = document.createElement('span');
  identity.className = 'saved-connection-identity';

  const name = document.createElement('span');
  name.className = 'saved-connection-name';
  name.textContent = profile.label;

  const badge = document.createElement('span');
  badge.className = 'badge saved-connection-environment';
  badge.dataset.environmentColor = environment.color;
  badge.textContent = environment.name;
  if (environment.readOnly) {
    badge.append(' 🔒');
    badge.title = 'Read-only environment';
  }
  identity.append(name, badge);

  const menuToggle = document.createElement('button');
  menuToggle.type = 'button';
  menuToggle.className = 'btn saved-connection-menu-toggle';
  menuToggle.dataset.variant = 'ghost';
  menuToggle.dataset.size = 'icon-sm';
  menuToggle.title = 'Connection actions';
  menuToggle.textContent = '⋯';

  const menu = document.createElement('div');
  menu.className = 'saved-connection-menu';
  menu.popover = 'auto';
  menuToggle.popoverTargetElement = menu;

  function addMenuAction(text: string, icon: 'edit' | 'disconnect' | 'delete', run: () => void): void {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    button.dataset.size = 'sm';
    button.dataset.variant = 'ghost';

    const symbol = document.createElement('span');
    symbol.className = 'saved-connection-menu-icon';
    symbol.dataset.icon = icon;
    if (icon === 'edit') symbol.textContent = '✎';
    if (icon === 'delete') symbol.textContent = '🗑︎';
    button.append(symbol, text);

    button.addEventListener('click', () => {
      menu.hidePopover();
      run();
    });
    menu.append(button);
  }

  addMenuAction('Edit', 'edit', () => actions.edit(profile));
  if (active) addMenuAction('Disconnect', 'disconnect', actions.disconnect);
  addMenuAction('Delete', 'delete', () => actions.remove(profile));
  heading.append(identity, menuToggle, menu);

  const details = document.createElement('span');
  details.className = 'saved-connection-details';
  const fields = [
    ['Server', profile.host, `:${profile.port}`],
    ['Database', profile.database || 'Not provided'],
    ['User', profile.user],
  ];
  if (profile.sshTunnel) fields.push(['SSH', profile.sshTunnel.host, `:${profile.sshTunnel.port}`]);

  for (const [label, value, port] of fields) {
    const detail = document.createElement('span');
    detail.className = 'saved-connection-detail';

    const field = document.createElement('span');
    field.className = 'saved-connection-field';
    field.textContent = label;

    const content = document.createElement('span');
    content.className = 'saved-connection-value';
    content.textContent = port && value.includes(':') && !value.startsWith('[') ? `[${value}]` : value;
    if (port) {
      const suffix = document.createElement('span');
      suffix.className = 'saved-connection-port';
      suffix.textContent = port;
      content.append(document.createElement('wbr'), suffix);
    }

    detail.append(field, content);
    details.append(detail);
  }

  const footer = document.createElement('span');
  footer.className = 'saved-connection-footer';

  const status = document.createElement('span');
  status.className = 'saved-connection-status';
  status.textContent = active ? 'Active' : 'Inactive';

  const action = document.createElement('button');
  action.type = 'button';
  action.className = 'btn saved-connection-action';
  action.dataset.size = 'sm';
  action.dataset.variant = 'outline';
  action.textContent = active ? 'View tables' : 'Connect';
  action.addEventListener('click', () => actions.open(profile));
  footer.append(status, action);

  card.append(heading, details, footer);
  return card;
}
