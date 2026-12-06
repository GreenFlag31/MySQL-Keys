/// <reference lib="dom" />

import type { EditRecordRequest, TablePreview } from './tables-interfaces.js';
import { updateStatus } from './tables-feedback.mjs';

type Changes = EditRecordRequest['changes'];

export function initializeRecordDialogs(copy: (text: string) => void, save: (row: number, changes: Changes) => void) {
  const menu = document.getElementById('record-menu')!;
  const edit = document.querySelector<HTMLButtonElement>('#record-edit')!;
  const jsonDialog = document.querySelector<HTMLDialogElement>('#record-json')!;
  const json = document.getElementById('record-json-content')!;
  const copyStatus = document.getElementById('record-copy-status')!;
  const copyButton = document.querySelector<HTMLButtonElement>('#record-copy')!;
  const editor = document.querySelector<HTMLDialogElement>('#record-editor')!;
  const form = document.querySelector<HTMLFormElement>('#record-edit-form')!;
  const fields = document.getElementById('record-edit-fields')!;
  const editStatus = document.getElementById('record-edit-status')!;
  const saveButton = document.querySelector<HTMLButtonElement>('#record-save')!;
  const cancel = document.querySelector<HTMLButtonElement>('#record-edit-cancel')!;
  let menuSelection: { result: TablePreview; row: number } | undefined;
  let editedRow = 0;
  let readChanges: (() => Changes[number] | undefined)[] = [];

  function closeMenu(): void {
    if (menu.matches(':popover-open')) menu.hidePopover();
    menuSelection = undefined;
  }

  function viewJson(record: TablePreview['rows'][number]): void {
    closeMenu();
    json.textContent = record.json;
    updateStatus(copyStatus, '');
    jsonDialog.showModal();
  }

  function openMenu(event: MouseEvent, result: TablePreview, row: number, busy: boolean): void {
    event.preventDefault();
    event.stopPropagation();
    menuSelection = { result, row };
    edit.disabled = busy || !result.columns.some(column => column.editable);
    edit.title = result.editRestriction || (edit.disabled ? 'Edits are unavailable right now.' : '');
    if (!menu.matches(':popover-open')) menu.showPopover();

    menu.style.left = `${Math.max(4, Math.min(event.clientX, window.innerWidth - menu.offsetWidth - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(event.clientY, window.innerHeight - menu.offsetHeight - 4))}px`;
  }

  function openEditor(result: TablePreview, row: number): void {
    editedRow = row;
    readChanges = [];
    fields.replaceChildren();

    result.columns.forEach((column, index) => {
      if (!column.editable) return;

      const { control, readChange } = createEditField(column, result.rows[row].cells[index], index);
      readChanges.push(readChange);
      fields.append(control);
    });

    updateStatus(editStatus, '');
    editor.showModal();
  }

  function setSaving(saving: boolean): void {
    saveButton.disabled = saving;
    cancel.disabled = saving;
    fields.querySelectorAll('fieldset').forEach(field => { field.disabled = saving; });
  }

  document.addEventListener('pointerdown', event => {
    if (menuSelection && !menu.contains(event.target as Node)) closeMenu();
  });
  document.getElementById('tables-preview-grid')!.addEventListener('scroll', closeMenu);
  window.addEventListener('resize', closeMenu);
  menu.querySelector('#record-view-json')!.addEventListener('click', () => {
    if (menuSelection) viewJson(menuSelection.result.rows[menuSelection.row]);
  });
  edit.addEventListener('click', () => {
    if (!menuSelection) return;

    const { result, row } = menuSelection;
    closeMenu();
    openEditor(result, row);
  });
  document.getElementById('record-json-close')!.addEventListener('click', () => jsonDialog.close());
  copyButton.addEventListener('click', () => {
    if (!json.textContent) return;

    copyButton.disabled = true;
    copy(json.textContent);
  });
  cancel.addEventListener('click', () => editor.close());
  editor.addEventListener('cancel', event => {
    if (saveButton.disabled) event.preventDefault();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (saveButton.disabled) return;

    const changes = readChanges.flatMap(readChange => readChange() ?? []);
    if (!changes.length) {
      editor.close();
      return;
    }

    setSaving(true);
    updateStatus(editStatus, 'Saving…');
    save(editedRow, changes);
  });

  return {
    viewJson,
    openMenu,
    closeMenu,
    modalOpen: () => jsonDialog.open || editor.open,
    closeOpenMenu() {
      if (!menuSelection) return false;
      closeMenu();
      return true;
    },
    saved() {
      setSaving(false);
      editor.close();
    },
    saveError(text: string) {
      setSaving(false);
      updateStatus(editStatus, text, true);
    },
    copied(success: boolean) {
      copyButton.disabled = false;
      if (jsonDialog.open) updateStatus(copyStatus, success ? 'Copied' : 'Could not copy JSON.', !success);
    },
    reset() {
      closeMenu();
      jsonDialog.close();
      editor.close();
      json.textContent = '';
      fields.replaceChildren();
      readChanges = [];
      setSaving(false);
    },
  };
}

function createEditField(column: TablePreview['columns'][number], value: string | null, index: number) {
  const fieldset = document.createElement('fieldset');
  fieldset.className = 'record-edit-field';
  const label = document.createElement('label');
  label.htmlFor = `record-column-${index}`;
  label.textContent = column.name;
  const type = document.createElement('small');
  type.textContent = column.type;
  label.append(type);

  const multiline = /^(?:\w*text|json)\b/i.test(column.type) || /[\r\n]/.test(value ?? '');
  const input = multiline ? document.createElement('textarea') : document.createElement('input');
  input.id = label.htmlFor;
  input.className = multiline ? 'textarea' : 'input';
  input.spellcheck = false;
  input.value = value ?? '';
  input.disabled = value === null;
  fieldset.append(label, input);

  const nullToggle = document.createElement('input');
  if (column.nullable) {
    const nullLabel = document.createElement('label');
    nullLabel.className = 'record-null-toggle';
    nullToggle.className = 'input';
    nullToggle.type = 'checkbox';
    nullToggle.checked = value === null;
    nullToggle.addEventListener('change', () => { input.disabled = nullToggle.checked; });
    nullLabel.append(nullToggle, 'NULL');
    fieldset.append(nullLabel);
  }

  const initialValue = value === null ? null : input.value;
  return {
    control: fieldset,
    readChange() {
      const next = nullToggle.checked ? null : input.value;
      if (next !== initialValue) return { column: index, value: next };
    },
  };
}
