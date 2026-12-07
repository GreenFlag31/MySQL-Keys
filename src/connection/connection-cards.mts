/// <reference lib="dom" />

import type { SavedConnection } from './connection-interfaces.js';
import type { Environment } from '../environments/environment-interfaces.js';

export function createConnectionCard(
  profile: SavedConnection,
  environment: Environment,
  activeProfileId: string | undefined,
  open: (profile: SavedConnection) => void,
): HTMLLIElement {
  const active = profile.id === activeProfileId;
  const item = document.createElement('li');
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'card saved-connection';
  card.dataset.active = String(active);
  card.disabled = Boolean(activeProfileId && !active);

  const heading = document.createElement('span');
  heading.className = 'saved-connection-heading';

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
  heading.append(name, badge);

  const details = document.createElement('span');
  details.className = 'saved-connection-details';
  const host = profile.host.includes(':') && !profile.host.startsWith('[')
    ? `[${profile.host}]`
    : profile.host;
  const fields = [
    ['Database', profile.database || 'Not provided'],
    ['Server', `${host}:${profile.port}`],
    ['User', profile.user],
  ];

  for (const [label, value] of fields) {
    const field = document.createElement('span');
    field.className = 'saved-connection-field';
    field.textContent = label;

    const content = document.createElement('span');
    content.className = 'saved-connection-value';
    content.textContent = value;

    details.append(field, content);
  }

  const footer = document.createElement('span');
  footer.className = 'saved-connection-footer';

  const status = document.createElement('span');
  status.className = 'saved-connection-status';
  status.textContent = active ? 'Active' : 'Inactive';

  const action = document.createElement('span');
  action.className = 'saved-connection-action';
  action.textContent = active ? 'View tables' : 'Connect';
  footer.append(status, action);

  card.append(heading, details, footer);
  card.addEventListener('click', () => open(profile));
  item.append(card);
  return item;
}
