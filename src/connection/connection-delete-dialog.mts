/// <reference lib="dom" />

import { renderEnvironmentBadge } from '../environments/environment-badge.mjs';
import type { Environment } from '../environments/environment-interfaces.js';
import { updateStatus } from '../tables/tables-feedback.mjs';
import { submitOnCtrlEnter } from '../tables/tables-form.mjs';
import type { SavedConnection } from './connection-interfaces.js';

export function initializeConnectionDeleteDialog(remove: (id: string) => boolean) {
  const dialog = document.querySelector<HTMLDialogElement>('#connection-delete-dialog')!;
  const form = dialog.querySelector('form')!;
  const target = document.getElementById('connection-delete-target')!;
  const badge = dialog.querySelector<HTMLElement>('[data-dialog-environment]')!;
  const activeWarning = document.getElementById('connection-delete-active')!;
  const feedback = document.getElementById('connection-delete-feedback')!;
  const cancel = form.querySelector<HTMLButtonElement>('#connection-delete-cancel')!;
  const confirm = form.querySelector<HTMLButtonElement>('#connection-delete-confirm')!;
  let selectedId: string | undefined;

  function setDeleting(deleting: boolean): void {
    cancel.disabled = confirm.disabled = deleting;
  }

  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (cancel.disabled) event.preventDefault();
  });
  form.addEventListener('keydown', event => submitOnCtrlEnter(event, form, confirm));
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || confirm.disabled || !selectedId || !remove(selectedId)) return;

    setDeleting(true);
    updateStatus(feedback, 'Deleting…');
  });

  return {
    open(profile: SavedConnection, environment: Environment, active: boolean) {
      selectedId = profile.id;
      target.textContent = profile.label;
      renderEnvironmentBadge(badge, environment);
      activeWarning.hidden = !active;
      setDeleting(false);
      updateStatus(feedback, '');
      dialog.showModal();
    },
    deleted() {
      selectedId = undefined;
      setDeleting(false);
      dialog.close();
    },
    failed(text: string) {
      setDeleting(false);
      updateStatus(feedback, text, true);
      cancel.focus({ preventScroll: true });
    },
  };
}
