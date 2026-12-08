/// <reference lib="dom" />

import type { EditRecordRequest, TablePreview } from './tables-interfaces.js';
import { updateStatus } from './tables-feedback.mjs';

type Changes = EditRecordRequest['changes'];

export function initializeRecordDialogs(
  copy: (text: string) => void,
  save: (row: number, changes: Changes) => void,
  getEditTarget: () => string,
) {
  const grid = document.getElementById('tables-preview-grid')!;
  const menu = document.getElementById('record-menu')!;
  const menuActions = Array.from(menu.querySelectorAll('button'));
  const edit = document.querySelector<HTMLButtonElement>('#record-edit')!;
  const jsonDialog = document.querySelector<HTMLDialogElement>('#record-json')!;
  const json = document.getElementById('record-json-content')!;
  const copyStatus = document.getElementById('record-copy-status')!;
  const copyButton = document.querySelector<HTMLButtonElement>('#record-copy')!;
  const editor = document.querySelector<HTMLDialogElement>('#record-editor')!;
  const form = document.querySelector<HTMLFormElement>('#record-edit-form')!;
  const editTarget = document.getElementById('record-edit-target')!;
  const fields = document.getElementById('record-edit-fields')!;
  const editStatus = document.getElementById('record-edit-status')!;
  const saveButton = document.querySelector<HTMLButtonElement>('#record-save')!;
  const cancel = document.querySelector<HTMLButtonElement>('#record-edit-cancel')!;
  let readOnly = false;
  let menuSelection: {
    result: TablePreview;
    row: number;
    returnFocus?: HTMLTableRowElement;
    scrollTop: number;
    scrollLeft: number;
  } | undefined;
  let editedRow = 0;
  let readChanges: (() => Changes[number] | undefined)[] = [];

  function closeMenu(): void {
    const returnFocus = menu.contains(document.activeElement) ? menuSelection?.returnFocus : undefined;
    if (menu.matches(':popover-open')) menu.hidePopover();
    menuSelection = undefined;
    returnFocus?.focus({ preventScroll: true });
  }

  function viewJson(record: TablePreview['rows'][number]): void {
    closeMenu();
    json.replaceChildren(highlightJson(record.json));
    updateStatus(copyStatus, '');
    jsonDialog.showModal();
  }

  function openMenu(
    result: TablePreview,
    row: HTMLTableRowElement,
    busy: boolean,
    pointer?: { x: number; y: number },
  ): void {
    menuSelection = {
      result,
      row: row.sectionRowIndex,
      returnFocus: pointer ? undefined : row,
      scrollTop: grid.scrollTop,
      scrollLeft: grid.scrollLeft,
    };
    edit.disabled = readOnly || busy || !result.columns.some(column => column.editable);
    edit.title = readOnly ? 'This environment is read-only.'
      : result.editRestriction || (edit.disabled ? 'Edits are unavailable right now.' : '');
    if (!menu.matches(':popover-open')) menu.showPopover();

    // Au clavier, le menu part du bord visible de la grille, même après un défilement horizontal.
    const x = pointer?.x ?? grid.getBoundingClientRect().left;
    const y = pointer?.y ?? row.getBoundingClientRect().bottom;
    menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - menu.offsetWidth - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - menu.offsetHeight - 4))}px`;

    if (!pointer) menuActions.find(button => !button.disabled)?.focus({ preventScroll: true });
  }

  function openEditor(result: TablePreview, row: number): void {
    editedRow = row;
    readChanges = [];
    editTarget.textContent = getEditTarget();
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
  grid.addEventListener('scroll', () => {
    if (!menuSelection) return;

    // Un défilement déclenché par les flèches peut être signalé après l’ouverture du menu.
    if (grid.scrollTop !== menuSelection.scrollTop || grid.scrollLeft !== menuSelection.scrollLeft) closeMenu();
  });
  window.addEventListener('resize', closeMenu);
  menu.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;

    const actions = menuActions.filter(button => !button.disabled);
    const current = actions.findIndex(button => button === event.target);
    if (current < 0) return;

    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    actions[(current + step + actions.length) % actions.length].focus({ preventScroll: true });
  });
  menu.querySelector('#record-view-json')!.addEventListener('click', () => {
    if (menuSelection) viewJson(menuSelection.result.rows[menuSelection.row]);
  });
  edit.addEventListener('click', () => {
    if (readOnly || !menuSelection) return;

    const { result, row } = menuSelection;
    closeMenu();
    openEditor(result, row);
  });
  document.getElementById('record-json-close')!.addEventListener('click', () => jsonDialog.close());
  document.addEventListener('keydown', event => {
    if (!jsonDialog.open || event.key !== 'Enter' || event.defaultPrevented || event.isComposing) return;
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;

    event.preventDefault();
    if (!event.repeat) copyButton.click();
  });
  copyButton.addEventListener('click', () => {
    if (!json.textContent) return;

    copyButton.disabled = true;
    copy(json.textContent);
  });
  cancel.addEventListener('click', () => editor.close());
  editor.addEventListener('cancel', event => {
    if (saveButton.disabled) event.preventDefault();
  });
  form.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.metaKey || event.isComposing) return;
    if (!event.ctrlKey && !(event.target instanceof HTMLInputElement)) return;

    event.preventDefault();
    if (!event.repeat && !saveButton.disabled) form.requestSubmit(saveButton);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (readOnly || saveButton.disabled) return;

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
    setReadOnly(value: boolean) {
      if (value === readOnly) return;

      readOnly = value;
      closeMenu();
    },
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

function highlightJson(source: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  // Le texte est repris tel quel, y compris les espaces et les entiers au-delà de Number.MAX_SAFE_INTEGER.
  const tokens = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(?:true|false|null)\b/g;
  let offset = 0;

  for (const match of source.matchAll(tokens)) {
    const [token, quoted, separator, number] = match;
    fragment.append(source.slice(offset, match.index));

    const span = document.createElement('span');
    span.dataset.jsonToken = separator ? 'key' : quoted ? 'string' : number ? 'number' : 'literal';
    span.textContent = quoted ?? token;
    fragment.append(span, separator ?? '');
    offset = match.index + token.length;
  }

  fragment.append(source.slice(offset));
  return fragment;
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
