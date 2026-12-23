import { shortcut } from '../shortcuts-view';

export function databasePickerView(id: string, { showFavoriteShortcut = true } = {}): string {
  return `<div class="tables-database-picker">
    <div class="tables-database-heading">
      <label class="label" for="${id}">Database</label>
      ${showFavoriteShortcut ? `<div class="shortcut-hints tables-database-hints">
        ${shortcut('Toggle favorite', 'Alt', 'Enter')}
      </div>` : ''}
    </div>
    <div id="${id}-picker" class="combobox" data-auto-highlight="true">
      <input id="${id}" class="input" type="search" role="combobox" aria-controls="${id}-options"
        placeholder="Search databases…" autocomplete="off" spellcheck="false" disabled>
      <input type="hidden">
      <div data-popover aria-hidden="true">
        <div id="${id}-options" class="scrollbar scrollbar-thin" role="listbox" data-empty="No matching databases."></div>
      </div>
    </div>
  </div>`;
}
