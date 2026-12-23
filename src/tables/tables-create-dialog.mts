/// <reference lib="dom" />

import type { CreateSchemaRequest, TablesReply } from './tables-interfaces.js';
import { updateStatus } from './tables-feedback.mjs';
import type { createSqlEditor } from './tables-sql-editor.mjs';
import { submitOnCtrlEnter } from './tables-form.mjs';

const TEMPLATES = {
  'create-database': createTemplate(
    'Create database',
    'my_database',
    'CREATE DATABASE IF NOT EXISTS `${1:my_database}`\n  CHARACTER SET utf8mb4\n  COLLATE utf8mb4_unicode_ci;',
  ),
  'create-table': createTemplate(
    'Create table',
    'my_table',
    'CREATE TABLE IF NOT EXISTS `${1:my_table}` (\n  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY\n  ${0}\n);',
  ),
};

/** Gives the fallback textarea the same SQL with the CodeMirror placeholder markers removed. */
function createTemplate(title: string, name: string, snippet: string) {
  const nameField = '${1:' + name + '}';
  const anchor = snippet.indexOf(nameField);
  const sql = snippet.replace(nameField, name).replace('${0}', '');
  return { title, snippet, sql, anchor, head: anchor + name.length };
}

export function initializeCreateDialog(
  send: (request: CreateSchemaRequest) => void,
  nextRequestId: () => number,
  refresh: (type: CreateSchemaRequest['type']) => void,
) {
  const createDatabase = document.querySelector<HTMLButtonElement>('#tables-create-database')!;
  const createTable = document.querySelector<HTMLButtonElement>('#tables-create-table')!;
  const dialog = document.querySelector<HTMLDialogElement>('#tables-create-dialog')!;
  const form = dialog.querySelector('form')!;
  const title = document.getElementById('tables-create-title')!;
  const target = document.getElementById('tables-create-target')!;
  const field = document.getElementById('tables-create-sql')!;
  const fallback = field.querySelector('textarea')!;
  const status = document.getElementById('tables-create-status')!;
  const cancel = form.querySelector<HTMLButtonElement>('#tables-create-cancel')!;
  const run = form.querySelector<HTMLButtonElement>('[type="submit"]')!;

  let database: string | undefined;
  let readOnly = false;
  let type: CreateSchemaRequest['type'] = 'create-database';
  let pending: CreateSchemaRequest | undefined;
  let editor: ReturnType<typeof createSqlEditor> | undefined;
  let loadingEditor = false;

  function updateButtons(): void {
    const restriction = readOnly ? 'This environment is read-only.' : '';
    createDatabase.disabled = readOnly;
    createDatabase.title = restriction;
    createTable.disabled = readOnly || !database;
    createTable.title = restriction || (database ? '' : 'Select a database first.');
  }

  function updateRunning(): void {
    const running = Boolean(pending);
    run.disabled = running || readOnly;
    cancel.disabled = running;
    run.toggleAttribute('data-loading', running);
    fallback.readOnly = run.disabled;
    editor?.setReadOnly(run.disabled);
  }

  /** Upgrades to the interactive template only while the original text and selection are still in place. */
  async function loadEditor(): Promise<void> {
    if (editor || loadingEditor) return;

    loadingEditor = true;
    try {
      const { createSqlEditor } = await import('./tables-sql-editor.mjs');
      const hadFocus = document.activeElement === fallback;
      editor = createSqlEditor(field, fallback);
      const { snippet, sql, anchor, head } = TEMPLATES[type];
      if (dialog.open && !fallback.readOnly && fallback.value === sql &&
          fallback.selectionStart === anchor && fallback.selectionEnd === head) {
        editor.openSnippet(snippet);
      }
      fallback.hidden = true;
      if (hadFocus) editor.focus();
    } catch (error) {
      console.error('Could not load the SQL query editor.', error);
    } finally {
      loadingEditor = false;
    }
  }

  function open(nextType: CreateSchemaRequest['type']): void {
    type = nextType;
    const template = TEMPLATES[type];
    title.textContent = template.title;
    target.hidden = type !== 'create-table';
    target.textContent = target.hidden ? '' : database ?? '';
    updateStatus(status, '');

    if (editor) editor.openSnippet(template.snippet);
    else {
      fallback.value = template.sql;
      fallback.setSelectionRange(template.anchor, template.head);
    }

    dialog.showModal();
    if (editor) editor.focus();
    else {
      fallback.focus();
      void loadEditor();
    }
  }

  createDatabase.addEventListener('click', () => open('create-database'));
  createTable.addEventListener('click', () => open('create-table'));
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (pending) event.preventDefault();
  });
  form.addEventListener('keydown', event => submitOnCtrlEnter(event, form, run));
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || run.disabled) return;

    const sql = (editor?.value ?? fallback.value).trim();
    if (!sql) {
      updateStatus(status, 'Enter a SQL statement.', true);
      return;
    }

    const requestId = nextRequestId();
    if (type === 'create-table') {
      if (!database) return;
      pending = { type, requestId, database, sql };
    } else {
      pending = { type, requestId, sql };
    }
    updateRunning();
    updateStatus(status, 'Running…');
    send(pending);
  });

  return {
    setDatabase(value?: string) {
      database = value;
      updateButtons();
    },
    setReadOnly(value: boolean) {
      readOnly = value;
      updateButtons();
      updateRunning();
      if (value && !pending) dialog.close();
    },
    reset() {
      database = undefined;
      pending = undefined;
      dialog.close();
      updateButtons();
      updateRunning();
    },
    receive(reply: TablesReply): boolean {
      if (reply.requestId !== pending?.requestId) return false;

      const { type } = pending;
      pending = undefined;
      updateRunning();
      if (reply.type === 'schema-created') {
        dialog.close();
        refresh(type);
      } else if (reply.type === 'tables-error') {
        updateStatus(status, reply.text, true);
        if (editor) editor.focus();
        else fallback.focus();
      }
      return true;
    },
  };
}
