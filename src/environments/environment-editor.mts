/// <reference lib="dom" />

import type { Environment, EnvironmentId } from './environment-interfaces.js';

export function initializeEnvironments(save: (environment: Environment) => void) {
  const select = document.querySelector<HTMLSelectElement>('#environment')!;
  const editButton = document.querySelector<HTMLButtonElement>('#edit-environment')!;
  const dialog = document.querySelector<HTMLDialogElement>('#environment-dialog')!;
  const form = document.querySelector<HTMLFormElement>('#environment-form')!;
  const fields = document.querySelector<HTMLFieldSetElement>('#environment-fields')!;
  const name = document.querySelector<HTMLInputElement>('#environment-name')!;
  const readOnly = form.querySelector<HTMLInputElement>('[name="readOnly"]')!;
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const cancel = document.querySelector<HTMLButtonElement>('#environment-cancel')!;
  const feedback = document.getElementById('environment-feedback')!;
  const banners = Array.from(document.querySelectorAll<HTMLElement>('[data-environment-banner]'), banner => ({
    banner,
    name: banner.querySelector<HTMLElement>('[data-environment-name]')!,
    lock: banner.querySelector<HTMLElement>('[data-environment-lock]')!,
  }));
  const environments = new Map<string, Environment>();
  let activeId: EnvironmentId | undefined;
  let draftId = '';
  let editingId: EnvironmentId | undefined;

  function render(): void {
    const environment = environments.get(activeId ?? select.value);
    for (const { banner, name, lock } of banners) {
      banner.hidden = !environment;
      if (!environment) continue;

      banner.dataset.environmentColor = environment.color;
      name.textContent = environment.name;
      lock.hidden = !environment.readOnly;
    }
  }

  function setSaving(saving: boolean): void {
    fields.disabled = submit.disabled = cancel.disabled = saving;
  }

  select.addEventListener('change', render);
  editButton.addEventListener('click', () => {
    const current = environments.get(select.value);
    if (!current) return;

    editingId = current.id;
    name.value = current.name;
    name.setCustomValidity('');
    readOnly.checked = current.readOnly;
    form.querySelector<HTMLInputElement>(`[name="color"][value="${current.color}"]`)!.checked = true;
    setSaving(false);
    feedback.hidden = true;
    dialog.showModal();
    name.select();
  });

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
    get: (id: EnvironmentId) => environments.get(id),
    load(list: Environment[]) {
      const selected = select.value;
      for (const environment of list) environments.set(environment.id, environment);
      select.replaceChildren(...list.map(({ id, name }) => new Option(name, id)));
      if (environments.has(selected)) select.value = selected;
      editButton.disabled = list.length === 0;
      render();
    },
    saved(environment: Environment) {
      environments.set(environment.id, environment);
      const option = Array.from(select.options).find(option => option.value === environment.id);
      if (option) option.text = environment.name;
      render();
      if (editingId === environment.id) dialog.close();
    },
    saveError(text: string) {
      setSaving(false);
      feedback.textContent = text;
      feedback.hidden = false;
    },
    setActive(id?: EnvironmentId) {
      // Une connexion enregistrée peut utiliser un autre environnement que le formulaire en cours.
      if (id && !activeId) draftId = select.value;
      if (id || activeId) select.value = id ?? draftId;
      activeId = id;
      render();
    },
    setBusy(busy: boolean) {
      editButton.disabled = busy;
    },
  };
}
