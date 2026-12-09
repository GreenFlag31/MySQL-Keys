/// <reference lib="dom" />

import type { EditRecordRequest, InsertColumn, RecordMutation, TablePreview } from './tables-interfaces.js';
import { updateStatus } from './tables-feedback.mjs';

type FieldValue = EditRecordRequest['changes'][number];

export function initializeRecordDialogs(
  copy: (text: string) => void,
  submit: (mutation: RecordMutation) => boolean,
  getTarget: () => string,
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
  const editorTitle = document.getElementById('record-editor-title')!;
  const editTarget = document.getElementById('record-edit-target')!;
  const fields = document.getElementById('record-edit-fields')!;
  const editStatus = document.getElementById('record-edit-status')!;
  const saveButton = document.querySelector<HTMLButtonElement>('#record-save')!;
  const saveLabel = document.getElementById('record-save-label')!;
  const cancel = document.querySelector<HTMLButtonElement>('#record-edit-cancel')!;
  const deleteDialog = document.querySelector<HTMLDialogElement>('#record-delete-dialog')!;
  const deleteForm = document.querySelector<HTMLFormElement>('#record-delete-form')!;
  const deleteTarget = document.getElementById('record-delete-target')!;
  const deleteStatus = document.getElementById('record-delete-status')!;
  const deleteConfirm = document.querySelector<HTMLButtonElement>('#record-delete-confirm')!;
  const deleteCancel = document.querySelector<HTMLButtonElement>('#record-delete-cancel')!;
  let readOnly = false;
  let menuSelection: {
    result: TablePreview;
    row: number;
    returnFocus?: HTMLTableRowElement;
    scrollTop: number;
    scrollLeft: number;
  } | undefined;
  let editedRow: number | undefined;
  let readChanges: (() => FieldValue | undefined)[] = [];
  let rowsToDelete: number[] = [];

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
      : result.rowWriteRestriction || (edit.disabled ? 'Edits are unavailable right now.' : '');
    if (!menu.matches(':popover-open')) menu.showPopover();

    // Au clavier, le menu part du bord visible de la grille, même après un défilement horizontal.
    const x = pointer?.x ?? grid.getBoundingClientRect().left;
    const y = pointer?.y ?? row.getBoundingClientRect().bottom;
    menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - menu.offsetWidth - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - menu.offsetHeight - 4))}px`;

    if (!pointer) menuActions.find(button => !button.disabled)?.focus({ preventScroll: true });
  }

  function openEditor(result: TablePreview, row?: number): void {
    editedRow = row;
    const adding = row === undefined;
    editorTitle.textContent = adding ? 'Add record' : 'Edit record';
    saveLabel.textContent = adding ? 'Add record' : 'Save changes';
    editTarget.textContent = getTarget();

    const controls = adding
      ? result.insertColumns.map(createInsertField)
      : result.columns.flatMap((column, index) =>
        column.editable ? [createEditField(column, result.rows[row].cells[index], index)] : [],
      );
    readChanges = controls.map(({ readChange }) => readChange);
    fields.replaceChildren(...controls.map(({ control }) => control));
    if (adding && !controls.length) {
      const message = document.createElement('p');
      message.textContent = 'MySQL will use the table defaults.';
      fields.append(message);
    }

    updateStatus(editStatus, '');
    editor.showModal();
  }

  function setSaving(saving: boolean): void {
    saveButton.disabled = saving || readOnly;
    cancel.disabled = saving;
    fields.querySelectorAll('fieldset').forEach(field => { field.disabled = saving; });
  }

  function openDelete(rows: number[]): void {
    rowsToDelete = rows;
    const count = rows.length;
    deleteTarget.textContent = `Delete ${count} selected ${count === 1 ? 'record' : 'records'} from ${getTarget()}?`;
    updateStatus(deleteStatus, '');
    deleteDialog.showModal();
  }

  function setDeleting(deleting: boolean): void {
    deleteConfirm.disabled = deleting || readOnly;
    deleteCancel.disabled = deleting;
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
    if (cancel.disabled) event.preventDefault();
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

    const values = readChanges.flatMap(readChange => readChange() ?? []);
    if (editedRow !== undefined && !values.length) {
      editor.close();
      return;
    }

    const mutation: RecordMutation = editedRow === undefined
      ? { type: 'insert-record', values }
      : { type: 'edit-record', row: editedRow, changes: values };
    if (!submit(mutation)) return;

    setSaving(true);
    updateStatus(editStatus, 'Saving…');
  });
  deleteCancel.addEventListener('click', () => deleteDialog.close());
  deleteDialog.addEventListener('cancel', event => {
    if (deleteCancel.disabled) event.preventDefault();
  });
  deleteForm.addEventListener('submit', event => {
    event.preventDefault();
    if (deleteConfirm.disabled || !rowsToDelete.length) return;
    if (!submit({ type: 'delete-records', rows: rowsToDelete })) return;

    setDeleting(true);
    updateStatus(deleteStatus, 'Deleting…');
  });

  return {
    viewJson,
    openMenu,
    openEditor,
    openDelete,
    closeMenu,
    setReadOnly(value: boolean) {
      if (value === readOnly) return;

      readOnly = value;
      closeMenu();
      if (readOnly && !cancel.disabled) editor.close();
      if (readOnly && !deleteCancel.disabled) deleteDialog.close();
      saveButton.disabled = readOnly || cancel.disabled;
      deleteConfirm.disabled = readOnly || deleteCancel.disabled;
    },
    modalOpen: () => jsonDialog.open || editor.open || deleteDialog.open,
    closeOpenMenu() {
      if (!menuSelection) return false;
      closeMenu();
      return true;
    },
    saved() {
      setSaving(false);
      editor.close();
    },
    deleted() {
      setDeleting(false);
      deleteDialog.close();
    },
    mutationError(type: RecordMutation['type'], text: string) {
      if (type === 'delete-records') {
        setDeleting(false);
        updateStatus(deleteStatus, text, true);
        return;
      }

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
      deleteDialog.close();
      json.textContent = '';
      fields.replaceChildren();
      readChanges = [];
      rowsToDelete = [];
      setSaving(false);
      setDeleting(false);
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
  const { control, input } = createRecordField(column, value, index);
  control.append(input);

  let emptyMeansNull = column.nullable && value !== '';
  if (emptyMeansNull) input.placeholder = 'NULL';

  // Une chaîne vide déjà stockée reste distincte de NULL tant que le champ n'est pas modifié.
  if (column.nullable && value === '') {
    input.addEventListener('input', () => {
      emptyMeansNull = true;
      input.placeholder = 'NULL';
    }, { once: true });
  }

  const initialValue = value === null ? null : input.value;
  return {
    control,
    readChange() {
      const next = emptyMeansNull && input.value === '' ? null : input.value;
      if (next !== initialValue) return { column: index, value: next };
    },
  };
}

function createInsertField(column: InsertColumn, index: number) {
  const { control, input } = createRecordField(column, '', index);
  if (!column.optional) {
    control.append(input);
    return { control, readChange: () => ({ column: index, value: input.value }) };
  }

  // Le mode « Default » omet la colonne, alors que « Value » peut envoyer une chaîne vide.
  const mode = document.createElement('select');
  mode.className = 'select';
  mode.title = `Value for ${column.name}`;
  mode.add(new Option('Default', 'default'));
  mode.add(new Option('Value', 'value'));
  if (column.nullable) mode.add(new Option('NULL', 'null'));

  input.disabled = true;
  mode.addEventListener('change', () => {
    input.disabled = mode.value !== 'value';
  });

  const valueControl = document.createElement('div');
  valueControl.className = 'record-insert-value';
  valueControl.append(mode, input);
  control.append(valueControl);

  return {
    control,
    readChange() {
      if (mode.value === 'default') return;

      return { column: index, value: mode.value === 'null' ? null : input.value };
    },
  };
}

function createRecordField(column: Pick<InsertColumn, 'name' | 'type'>, value: string | null, index: number) {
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
  fieldset.append(label);

  return { control: fieldset, input };
}
