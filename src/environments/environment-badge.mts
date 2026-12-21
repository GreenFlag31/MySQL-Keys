/// <reference lib="dom" />

import type { Environment } from './environment-interfaces.js';

type BadgeEnvironment = Pick<Environment, 'name' | 'color'> & Partial<Pick<Environment, 'readOnly'>>;

export function renderEnvironmentBadge(badge: HTMLElement, environment?: BadgeEnvironment): void {
  badge.hidden = !environment;
  badge.textContent = environment?.name ?? '';
  badge.title = '';
  if (!environment) {
    badge.removeAttribute('data-environment-color');
    return;
  }

  badge.dataset.environmentColor = environment.color;
  if (environment.readOnly) {
    badge.append(' 🔒');
    badge.title = 'Read-only environment';
  }
}
