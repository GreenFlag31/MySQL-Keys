/// <reference lib="dom" />

import {
  acceptCompletion,
  autocompletion,
  closeCompletion,
  completionKeymap,
  currentCompletions,
  ifNotIn,
  nextSnippetField,
  snippet,
  snippetKeymap,
} from '@codemirror/autocomplete';
import { history, historyKeymap, insertNewlineAndIndent, selectAll } from '@codemirror/commands';
import { MySQL, schemaCompletionSource, sql } from '@codemirror/lang-sql';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, Transaction } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { tags } from '@lezer/highlight';

const SQL_HIGHLIGHT_STYLE = HighlightStyle.define([
  { tag: [tags.keyword, tags.bool, tags.null], class: 'sql-keyword' },
  { tag: [tags.string, tags.special(tags.string)], class: 'sql-string' },
  { tag: tags.number, class: 'sql-number' },
  { tag: [tags.typeName, tags.standard(tags.name)], class: 'sql-type' },
  { tag: tags.comment, class: 'sql-comment' },
]);

/**
 * Use the webview's nonce for CodeMirror styles. Insert plain text to avoid Chromium copying keyword colors.
 * Keep Tab in the editor while suggestions are open. Leave Escape available to close the snippet dialog.
 */
export function createSqlEditor(field: HTMLElement, input: HTMLTextAreaElement) {
  const schema = new Compartment();
  const readOnly = new Compartment();
  const maxQueryLength = input.maxLength;
  const styleNonce = document.querySelector<HTMLScriptElement>('script[type="module"][nonce]')?.nonce ?? '';
  const extensions = [
    EditorView.cspNonce.of(styleNonce),
    EditorState.changeFilter.of(({ newDoc }) => newDoc.length <= maxQueryLength),
    EditorView.domEventHandlers({
      beforeinput(event, view) {
        if (event.inputType !== 'insertText' || !event.cancelable || event.isComposing || !event.data) return false;

        if (!view.state.readOnly) {
          view.dispatch(view.state.replaceSelection(event.data), { userEvent: 'input.type', scrollIntoView: true });
        }
        return true;
      },
    }),
    sql({ dialect: MySQL, upperCaseKeywords: true }),
    syntaxHighlighting(SQL_HIGHLIGHT_STYLE),
    placeholder(input.placeholder),
    autocompletion({ defaultKeymap: false }),
    snippetKeymap.of([{ key: 'Tab', run: nextSnippetField }]),
    history(),
    keymap.of([
      ...completionKeymap.filter(binding => binding.key !== 'Enter'),
      { key: 'Enter', run: insertNewlineAndIndent, preventDefault: true },
      { key: 'Tab', run: view => acceptCompletion(view) || currentCompletions(view.state).length > 0 },
      { key: 'Mod-a', run: selectAll },
      ...historyKeymap,
    ]),
  ];

  const editorExtensions = (locked: boolean) => [
    extensions,
    schema.of([]),
    readOnly.of(EditorState.readOnly.of(locked)),
  ];

  const view = new EditorView({
    parent: field,
    state: EditorState.create({
      doc: input.value,
      selection: { anchor: input.selectionStart, head: input.selectionEnd },
      extensions: editorExtensions(input.readOnly),
    }),
  });

  return {
    get value(): string {
      return view.state.doc.toString();
    },
    focus() {
      view.focus();
    },
    setValue(value: string) {
      const doc = view.state.toText(value);
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: doc },
        selection: { anchor: doc.length },
        scrollIntoView: true,
      });
    },
    /**
     * Clear undo history when opening a new query.
     */
    open(value: string) {
      const doc = view.state.toText(value);
      view.setState(EditorState.create({
        doc,
        selection: { anchor: doc.length },
        extensions: editorExtensions(false),
      }));
    },
    /**
     * Start undo history after inserting the template so undo brings back the original template.
     */
    openSnippet(template: string) {
      const state = EditorState.create({ extensions: editorExtensions(false) });
      snippet(template)({
        state,
        dispatch({ changes, selection, effects }) {
          view.setState(state.update({
            changes,
            selection,
            effects,
            annotations: Transaction.addToHistory.of(false),
          }).state);
        },
      }, null, 0, 0);
    },
    setReadOnly(value: boolean) {
      if (value === view.state.readOnly) return;

      if (value) closeCompletion(view);
      view.dispatch({ effects: readOnly.reconfigure(EditorState.readOnly.of(value)) });
    },
    /**
     * Escape dots in names like `sales.eu` because CodeMirror uses dots to split schema names from table names.
     */
    setSchema(database: string, table: string, tables: string[], columns: string[]) {
      const tablesInDatabase = Object.fromEntries(tables.map(name => [
        name.replaceAll('.', '\\.'),
        name === table ? columns : [],
      ]));
      const source = schemaCompletionSource({
        dialect: MySQL,
        schema: { [database.replaceAll('.', '\\.')]: tablesInDatabase },
        defaultSchema: database,
        defaultTable: table,
      });
      view.dispatch({
        effects: schema.reconfigure(MySQL.language.data.of({
          autocomplete: ifNotIn(['String', 'LineComment', 'BlockComment'], source),
        })),
      });
    },
  };
}
