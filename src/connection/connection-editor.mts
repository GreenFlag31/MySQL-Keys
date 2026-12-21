/// <reference lib="dom" />

import { updateStatus } from '../tables/tables-feedback.mjs';
import { initializeConnectionFields } from './connection-fields.mjs';
import type { SavedConnection, UpdateConnectionRequest } from './connection-interfaces.js';

export function initializeConnectionEditor(
  save: (request: UpdateConnectionRequest) => void,
  choosePrivateKey: () => void,
) {
  const dialog = document.querySelector<HTMLDialogElement>('#connection-editor')!;
  const form = document.querySelector<HTMLFormElement>('#connection-edit-form')!;
  const fields = form.querySelector('fieldset')!;
  const password = form.querySelector<HTMLInputElement>('[name="password"]')!;
  const changePassword = form.querySelector<HTMLInputElement>('[name="changePassword"]')!;
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const cancel = document.querySelector<HTMLButtonElement>('#connection-edit-cancel')!;
  const target = document.getElementById('connection-edit-target')!;
  const feedback = document.getElementById('connection-edit-feedback')!;
  const connectionFields = initializeConnectionFields(form, choosePrivateKey);
  let editingId: string | undefined;

  function setSaving(saving: boolean): void {
    fields.disabled = submit.disabled = cancel.disabled = saving;
  }

  changePassword.addEventListener('change', () => {
    password.disabled = !changePassword.checked;
    if (changePassword.checked) {
      password.placeholder = 'Leave empty for no password';
      password.focus();
    } else {
      password.value = '';
      password.placeholder = 'Saved password';
    }
  });

  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (submit.disabled) event.preventDefault();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!editingId || submit.disabled || !connectionFields.validate()) return;

    const values = new FormData(form);
    const details = connectionFields.read(values);
    setSaving(true);
    updateStatus(feedback, 'Saving changes…');
    save({
      type: 'update-connection',
      id: editingId,
      ...details,
      password: changePassword.checked ? password.value : undefined,
    });
  });
  dialog.addEventListener('close', () => form.reset());

  return {
    open({ id, sshTunnel, ...details }: SavedConnection) {
      editingId = id;
      target.textContent = details.label;
      form.reset();
      password.disabled = true;
      password.placeholder = 'Saved password';
      for (const [name, value] of Object.entries(details)) {
        const field = form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
        field.value = String(value);
      }

      connectionFields.reset(sshTunnel);
      setSaving(false);
      updateStatus(feedback, '');
      dialog.showModal();
    },
    setPrivateKeyPath(path: string) {
      if (dialog.open) connectionFields.setPrivateKeyPath(path);
    },
    saved() {
      dialog.close();
    },
    saveError(text: string) {
      setSaving(false);
      updateStatus(feedback, text, true);
    },
  };
}
