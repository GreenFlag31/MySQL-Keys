/// <reference lib="dom" />

import { acceptCompletion, autocompletion, closeCompletion, currentCompletions, ifNotIn } from '@codemirror/autocomplete';
import { history, historyKeymap, insertNewlineAndIndent, selectAll } from '@codemirror/commands';
import { MySQL, schemaCompletionSource, sql } from '@codemirror/lang-sql';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { tags } from '@lezer/highlight';

const highlighting = HighlightStyle.define([
  { tag: [tags.keyword, tags.bool, tags.null], class: 'sql-keyword' },
  { tag: [tags.string, tags.special(tags.string)], class: 'sql-string' },
  { tag: tags.number, class: 'sql-number' },
  { tag: [tags.typeName, tags.standard(tags.name)], class: 'sql-type' },
  { tag: tags.comment, class: 'sql-comment' },
]);

export function createSqlEditor(field: HTMLElement, input: HTMLTextAreaElement) {
  const schema = new Compartment();
  const readOnly = new Compartment();
  const maxQueryLength = input.maxLength;
  // La webview transmet le nonce sur son script pour autoriser les styles générés par CodeMirror.
  const styleNonce = document.querySelector<HTMLScriptElement>('script[type="module"][nonce]')?.nonce ?? '';
  const extensions = [
    EditorView.cspNonce.of(styleNonce),
    EditorState.changeFilter.of(({ newDoc }) => newDoc.length <= maxQueryLength),
    EditorView.domEventHandlers({
      beforeinput(event, view) {
        // Chromium peut recopier la couleur d'un mot-clé sous forme de style inline.
        if (event.inputType !== 'insertText' || !event.cancelable || event.isComposing || !event.data) return false;

        if (!view.state.readOnly) {
          view.dispatch(view.state.replaceSelection(event.data), { userEvent: 'input.type', scrollIntoView: true });
        }
        return true;
      },
    }),
    sql({ dialect: MySQL, upperCaseKeywords: true }),
    syntaxHighlighting(highlighting),
    placeholder(input.placeholder),
    autocompletion(),
    history(),
    keymap.of([
      // Quand la liste vient de s'ouvrir, CodeMirror protège brièvement la sélection.
      // Pendant ce délai, on empêche Entrée de lancer la requête et Tab de déplacer le focus.
      { key: 'Enter', run: view => currentCompletions(view.state).length > 0 },
      { key: 'Tab', run: view => acceptCompletion(view) || currentCompletions(view.state).length > 0 },
      { key: 'Shift-Enter', run: insertNewlineAndIndent },
      { key: 'Mod-a', run: selectAll },
      ...historyKeymap,
    ]),
  ];

  const view = new EditorView({
    parent: field,
    state: EditorState.create({
      doc: input.value,
      selection: { anchor: input.selectionStart, head: input.selectionEnd },
      extensions: [extensions, schema.of([]), readOnly.of(EditorState.readOnly.of(input.readOnly))],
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
    open(value: string) {
      // Changer de table efface aussi l'historique de saisie de la table précédente.
      const doc = view.state.toText(value);
      view.setState(EditorState.create({
        doc,
        selection: { anchor: doc.length },
        extensions: [extensions, schema.of([]), readOnly.of(EditorState.readOnly.of(false))],
      }));
    },
    setReadOnly(value: boolean) {
      if (value === view.state.readOnly) return;

      if (value) closeCompletion(view);
      view.dispatch({ effects: readOnly.reconfigure(EditorState.readOnly.of(value)) });
    },
    setSchema(database: string, table: string, tables: string[], columns: string[]) {
      // CodeMirror interprète les points non échappés comme des séparateurs de schéma.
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
