/// <reference lib="dom" />

import { renderEnvironmentBadge } from './environment-badge.mjs';
import type { Environment, EnvironmentId } from './environment-interfaces.js';

export function initializeEnvironments(save: (environment: Environment) => void) {
  const selectors = Array.from(document.querySelectorAll<HTMLElement>('.environment-controls'), controls => ({
    select: controls.querySelector<HTMLSelectElement>('select')!,
    editButton: controls.querySelector<HTMLButtonElement>('[data-edit-environment]')!,
  }));
  const dialog = document.querySelector<HTMLDialogElement>('#environment-dialog')!;
  const form = document.querySelector<HTMLFormElement>('#environment-form')!;
  const fields = document.querySelector<HTMLFieldSetElement>('#environment-fields')!;
  const name = document.querySelector<HTMLInputElement>('#environment-name')!;
  const readOnly = form.querySelector<HTMLInputElement>('[name="readOnly"]')!;
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const cancel = document.querySelector<HTMLButtonElement>('#environment-cancel')!;
  const badge = dialog.querySelector<HTMLElement>('[data-dialog-environment]')!;
  const feedback = document.getElementById('environment-feedback')!;
  const banner = document.querySelector<HTMLElement>('[data-environment-banner]')!;
  const bannerName = banner.querySelector<HTMLElement>('[data-environment-name]')!;
  const bannerLock = banner.querySelector<HTMLElement>('[data-environment-lock]')!;
  const environments = new Map<string, Environment>();
  let activeId: EnvironmentId | undefined;
  let editingId: EnvironmentId | undefined;

  function renderBanner(): void {
    const environment = activeId && environments.get(activeId);
    banner.hidden = !environment;
    if (!environment) return;

    banner.dataset.environmentColor = environment.color;
    bannerName.textContent = environment.name;
    bannerLock.hidden = !environment.readOnly;
  }

  function setSaving(saving: boolean): void {
    fields.disabled = submit.disabled = cancel.disabled = saving;
  }

  for (const { select, editButton } of selectors) {
    editButton.addEventListener('click', () => {
      const current = environments.get(select.value);
      if (!current) return;

      editingId = current.id;
      renderEnvironmentBadge(badge, current);
      name.value = current.name;
      name.setSelectionRange(0, name.value.length);
      name.setCustomValidity('');
      readOnly.checked = current.readOnly;
      form.querySelector<HTMLInputElement>(`[name="color"][value="${current.color}"]`)!.checked = true;
      setSaving(false);
      feedback.hidden = true;
      dialog.showModal();
    });
  }

  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (submit.disabled) event.preventDefault();
  });
  name.addEventListener('input', () => name.setCustomValidity(''));

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || !editingId || submit.disabled) return;

    const nextName = name.value.trim();
    if (!nextName) {
      name.setCustomValidity('Enter an environment name.');
      name.reportValidity();
      return;
    }

    const color = new FormData(form).get('color') as Environment['color'];
    setSaving(true);
    feedback.hidden = true;
    save({ id: editingId, name: nextName, color, readOnly: readOnly.checked });
  });

  return {
    get: (id: string) => environments.get(id),
    load(list: Environment[]) {
      for (const environment of list) environments.set(environment.id, environment);
      for (const { select, editButton } of selectors) {
        const selected = select.value;
        select.replaceChildren(...list.map(({ id, name }) => new Option(name, id)));
        if (list.some(environment => environment.id === selected)) select.value = selected;
        editButton.disabled = list.length === 0;
      }
      renderBanner();
    },
    saved(environment: Environment) {
      environments.set(environment.id, environment);
      for (const { select } of selectors) {
        const option = Array.from(select.options).find(option => option.value === environment.id);
        if (option) option.text = environment.name;
      }
      renderBanner();
      if (editingId === environment.id) dialog.close();
    },
    saveError(text: string) {
      setSaving(false);
      feedback.textContent = text;
      feedback.hidden = false;
    },
    setActive(id?: EnvironmentId) {
      activeId = id;
      renderBanner();
    },
  };
}
