/// <reference lib="dom" />

type BasecoatCombobox = HTMLElement & {
  close?: () => void;
  refresh?: () => void;
  setValue?: (value: string) => void;
};

export function initializeDatabasePicker(select: (database: string) => void) {
  const picker = document.querySelector<BasecoatCombobox>('#tables-database-picker')!;
  const search = picker.querySelector<HTMLInputElement>('#tables-database')!;
  const selection = picker.querySelector<HTMLInputElement>('input[type="hidden"]')!;
  const popover = picker.querySelector('[data-popover]')!;
  const options = document.getElementById('tables-database-options')!;
  let selected = '';

  function close(): void {
    picker.close?.();
    if (selection.value !== selected || search.value !== selected) picker.setValue?.(selected);
  }

  picker.addEventListener('change', () => {
    const database = selection.value;
    if (!database || popover.getAttribute('aria-hidden') !== 'false') return;

    selected = database;
    // Basecoat termine la sélection en redonnant le focus au champ base de données.
    queueMicrotask(() => select(database));
  });
  search.addEventListener('focus', () => {
    // On déclenche le clic de Basecoat pour ouvrir la liste aussi au clavier.
    search.click();
    search.select();
  });
  search.addEventListener('blur', close);
  search.addEventListener('keydown', event => {
    if (event.key === 'Escape') queueMicrotask(close);
  });
  options.addEventListener('mousedown', event => event.preventDefault());

  return {
    close,
    input: search,
    setDatabases(databases: string[]) {
      options.replaceChildren(...databases.map(database => {
        const option = document.createElement('div');
        option.setAttribute('role', 'option');
        option.dataset.value = database;
        option.textContent = database;
        return option;
      }));
      search.disabled = databases.length === 0;
      picker.refresh?.();
    },
    setSelection(database: string) {
      selected = database;
      close();
    },
  };
}
