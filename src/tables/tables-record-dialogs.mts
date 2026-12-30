/// <reference lib="dom" />

import { initializeContextMenu } from '../action-menu/context-menu.mjs';
import type { EditRecordRequest, InsertColumn, RecordMutation, RecordQueryOperation, TablePreview } from './tables-interfaces.js';
import { updateStatus } from './tables-feedback.mjs';

type FieldValue = EditRecordRequest['changes'][number];

/**
 * Arrow keys can trigger a scroll event after the menu opens. Close the menu only if the grid moved.
 * Focus the first invalid field to show the form error.
 */
export function initializeRecordDialogs(
  copy: (text: string) => void,
  submit: (mutation: RecordMutation) => boolean,
  getTarget: () => string,
  runConfirmedQuery: (sql: string) => void,
) {
  const grid = document.getElementById('tables-preview-grid')!;
  const menu = document.getElementById('record-menu')!;
  const showMenu = initializeContextMenu(menu);
  const edit = document.querySelector<HTMLButtonElement>('#record-edit')!;
  const remove = document.querySelector<HTMLButtonElement>('#record-delete')!;
  const jsonDialog = document.querySelector<HTMLDialogElement>('#record-json')!;
  const json = document.getElementById('record-json-content')!;
  const jsonContent = json.closest('section')!;
  const jsonTarget = document.getElementById('record-json-target')!;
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
  const deleteMessage = document.getElementById('record-delete-message')!;
  const deleteKey = document.getElementById('record-delete-key')!;
  const deleteKeyText = deleteKey.querySelector('code')!;
  const deleteStatus = document.getElementById('record-delete-status')!;
  const deleteConfirm = document.querySelector<HTMLButtonElement>('#record-delete-confirm')!;
  const deleteCancel = document.querySelector<HTMLButtonElement>('#record-delete-cancel')!;
  const queryDialog = document.querySelector<HTMLDialogElement>('#record-query-dialog')!;
  const queryForm = document.querySelector<HTMLFormElement>('#record-query-confirmation')!;
  const queryConfirm = document.querySelector<HTMLButtonElement>('#record-query-confirm')!;
  const queryTarget = document.getElementById('record-query-target')!;
  const queryWarning = document.getElementById('record-query-warning')!;
  const queryText = document.getElementById('record-query-text')!;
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
  let queryToConfirm = '';

  function closeMenu(): void {
    const returnFocus = menu.contains(document.activeElement) ? menuSelection?.returnFocus : undefined;
    if (menu.matches(':popover-open')) menu.hidePopover();
    menuSelection = undefined;
    returnFocus?.focus({ preventScroll: true });
  }

  function viewJson(record: TablePreview['rows'][number]): void {
    closeMenu();
    jsonTarget.textContent = getTarget();
    json.replaceChildren(highlightJson(record.json));
    updateStatus(copyStatus, '');
    jsonDialog.showModal();
  }

  /**
   * Open the keyboard menu at the edge of the visible grid after horizontal scrolling.
   */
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
    const x = pointer?.x ?? grid.getBoundingClientRect().left;
    const y = pointer?.y ?? row.getBoundingClientRect().bottom;
    showMenu(x, y, !pointer);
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
    deleteTarget.textContent = getTarget();
    deleteMessage.textContent = count === 1
      ? 'Permanently delete this record?'
      : `Permanently delete ${count} selected records?`;
    deleteKey.hidden = count !== 1;
    deleteKeyText.textContent = count === 1 ? result.rows[rows[0]].primaryKey.join(', ') : '';
    updateStatus(deleteStatus, '');
    deleteDialog.showModal();
  }

  function setDeleting(deleting: boolean): void {
    deleteConfirm.disabled = deleting || readOnly;
    deleteCancel.disabled = deleting;
  }

  function openQueryConfirmation(sql: string, operation: RecordQueryOperation, context: string): void {
    if (readOnly) return;

    closeMenu();
    queryToConfirm = sql;
    queryTarget.textContent = context;
    queryWarning.textContent = operation === 'DELETE'
      ? 'This DELETE may permanently remove every row from its target.'
      : 'This UPDATE may change every row in its target.';
    queryText.textContent = sql;
    queryDialog.showModal();
  }

  document.addEventListener('pointerdown', event => {
    if (menuSelection && !menu.contains(event.target as Node)) closeMenu();
  });
  grid.addEventListener('scroll', () => {
    if (!menuSelection) return;

    if (grid.scrollTop !== menuSelection.scrollTop || grid.scrollLeft !== menuSelection.scrollLeft) closeMenu();
  });
  window.addEventListener('resize', closeMenu);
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
  jsonContent.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing) return;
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
  document.getElementById('record-query-cancel')!.addEventListener('click', () => queryDialog.close());
  bindSubmitShortcut(queryForm, queryConfirm);
  queryForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!queryDialog.open || readOnly) return;

    queryDialog.close();
    runConfirmedQuery(queryToConfirm);
  });

  return {
    viewJson,
    openMenu,
    openEditor,
    openDelete,
    openQueryConfirmation,
    closeMenu,
    setReadOnly(value: boolean) {
      if (value === readOnly) return;

      readOnly = value;
      closeMenu();
      if (readOnly && !cancel.disabled) editor.close();
      if (readOnly && !deleteCancel.disabled) deleteDialog.close();
      if (readOnly) queryDialog.close();
      saveButton.disabled = readOnly || cancel.disabled;
      deleteConfirm.disabled = readOnly || deleteCancel.disabled;
    },
    modalOpen: () => jsonDialog.open || editor.open || deleteDialog.open || queryDialog.open,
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
      queryDialog.close();
      queryToConfirm = '';
      queryText.textContent = '';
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

/**
 * Submit on Ctrl+Enter. Block plain Enter in a single-line input so it can't save by accident.
 */
function bindSubmitShortcut(form: HTMLFormElement, button: HTMLButtonElement): void {
  form.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing) return;
    const confirm = event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey;
    if (!confirm && !(event.target instanceof HTMLInputElement)) return;

    event.preventDefault();
    if (confirm && !event.repeat && !button.disabled) form.requestSubmit(button);
  });
}

/**
 * Highlight the JSON as text to keep the spaces and all the digits in large numbers.
 */
function highlightJson(source: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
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

/**
 * Keep an empty string already in the database until the user edits it. Clearing a nullable field then sends NULL.
 */
function createEditField(column: TablePreview['columns'][number], value: string | null, index: number) {
  const { control, input } = createRecordField(column, value, index, !column.nullable);

  let emptyMeansNull = column.nullable && value !== '';
  if (emptyMeansNull) input.placeholder = 'NULL';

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

/**
 * Leave blank optional fields out of the INSERT so MySQL uses its defaults.
 */
function createInsertField(column: InsertColumn, index: number) {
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
