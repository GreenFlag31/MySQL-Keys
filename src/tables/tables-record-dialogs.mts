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
  const remove = document.querySelector<HTMLButtonElement>('#record-delete')!;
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
  const deleteTitle = document.getElementById('record-delete-title')!;
  const deleteTarget = document.getElementById('record-delete-target')!;
  const deleteKey = document.getElementById('record-delete-key')!;
  const deleteKeyText = deleteKey.querySelector('code')!;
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
    const restriction = readOnly ? 'This environment is read-only.'
      : result.rowWriteRestriction || (busy ? 'Record actions are unavailable right now.' : '');
    remove.disabled = Boolean(restriction);
    remove.title = restriction;
    edit.disabled = remove.disabled || !result.columns.some(column => column.editable);
    edit.title = restriction || (edit.disabled ? 'There are no editable columns in these results.' : '');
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

  function openDelete(result: TablePreview, rows: number[]): void {
    rowsToDelete = rows;
    const count = rows.length;
    deleteTitle.textContent = count === 1 ? 'Delete record' : 'Delete selected records';
    deleteTarget.textContent = count === 1
      ? `Delete this record from ${getTarget()}?`
      : `Delete ${count} selected records from ${getTarget()}?`;
    deleteKey.hidden = count !== 1;
    deleteKeyText.textContent = count === 1 ? result.rows[rows[0]].primaryKey.join(', ') : '';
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
  remove.addEventListener('click', () => {
    if (remove.disabled || !menuSelection) return;

    const { result, row } = menuSelection;
    closeMenu();
    openDelete(result, [row]);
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
  form.addEventListener('invalid', event => {
    // Chaque champ invalide déclenche cet événement. La modale affiche déjà son message.
    event.preventDefault();
    const firstInvalid = fields.querySelector<HTMLInputElement | HTMLTextAreaElement>('input:invalid, textarea:invalid');
    if (firstInvalid && event.target === firstInvalid) firstInvalid.focus();
  }, { capture: true });
  bindSubmitShortcut(form, saveButton);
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
  bindSubmitShortcut(deleteForm, deleteConfirm);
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

function bindSubmitShortcut(form: HTMLFormElement, button: HTMLButtonElement): void {
  form.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing) return;
    const confirm = event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey;
    if (!confirm && !(event.target instanceof HTMLInputElement)) return;

    // Entrée seule ne doit pas déclencher la soumission implicite depuis un champ.
    event.preventDefault();
    if (confirm && !event.repeat && !button.disabled) form.requestSubmit(button);
  });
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
  const { control, input } = createRecordField(column, value, index, !column.nullable);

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
  // En création, un champ vide peut laisser MySQL appliquer sa valeur par défaut.
  const { control, input } = createRecordField(column, '', index, !column.optional);
  if (column.optional) input.placeholder = column.defaultsToNull ? 'NULL' : 'MySQL default';

  return {
    control,
    readChange() {
      if (column.optional && input.value === '') return;

      return { column: index, value: input.value };
    },
  };
}

function createRecordField(
  column: Pick<InsertColumn, 'name' | 'type'>,
  value: string | null,
  index: number,
  required: boolean,
) {
  const fieldset = document.createElement('fieldset');
  fieldset.className = 'record-edit-field';
  const label = document.createElement('label');
  label.htmlFor = `record-column-${index}`;
  label.textContent = column.name;
  if (required) {
    const marker = document.createElement('span');
    marker.className = 'record-required-marker';
    marker.textContent = '*';
    marker.title = 'Required';
    label.append(marker);
  }

  const type = document.createElement('small');
  type.textContent = column.type;
  label.append(type);

  const multiline = /^(?:\w*text|json)\b/i.test(column.type) || /[\r\n]/.test(value ?? '');
  const input = multiline ? document.createElement('textarea') : document.createElement('input');
  input.id = label.htmlFor;
  input.className = multiline ? 'textarea' : 'input';
  input.spellcheck = false;
  input.required = required;
  input.value = value ?? '';
  fieldset.append(label, input);

  if (required) {
    const message = document.createElement('p');
    message.className = 'record-required-message';
    message.textContent = 'This field is required.';
    fieldset.append(message);
  }

  return { control: fieldset, input };
}
