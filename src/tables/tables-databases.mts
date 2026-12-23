/// <reference lib="dom" />

type BasecoatCombobox = HTMLElement & {
  close?: () => void;
  refresh?: () => void;
  setValue?: (value: string) => void;
};

export function initializeDatabasePicker(
  picker: BasecoatCombobox,
  select: (database: string) => void,
  saveFavorite?: (database: string, favorite: boolean) => void,
) {
  const search = picker.querySelector<HTMLInputElement>('input[type="search"]')!;
  const selection = picker.querySelector<HTMLInputElement>('input[type="hidden"]')!;
  const popover = picker.querySelector('[data-popover]')!;
  const options = popover.querySelector('[role="listbox"]')!;
  let selected = '';
  let databases: string[] = [];
  let favorites = new Set<string>();

  function close(): void {
    picker.close?.();
    if (selection.value !== selected || search.value !== selected) picker.setValue?.(selected);
  }

  function getHighlightedOption(): HTMLElement | null {
    const activeId = search.getAttribute('aria-activedescendant');
    return activeId ? document.getElementById(activeId) : null;
  }

  function createOption(database: string): HTMLElement {
    const option = document.createElement('div');
    option.setAttribute('role', 'option');
    option.dataset.value = database;
    option.dataset.label = database;

    const name = document.createElement('span');
    name.className = 'tables-database-name';
    name.textContent = database;
    option.append(name);
    if (!saveFavorite) return option;

    const isFavorite = favorites.has(database);
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'btn tables-database-star';
    star.dataset.variant = 'ghost';
    star.dataset.size = 'icon-xs';
    star.tabIndex = -1;
    star.toggleAttribute('data-favorite', isFavorite);
    star.textContent = isFavorite ? '★' : '☆';
    star.title = isFavorite ? 'Remove from favorites' : 'Add to favorites';
    star.addEventListener('click', event => {
      event.stopPropagation();
      saveFavorite(database, !isFavorite);
    });

    option.prepend(star);
    return option;
  }

  function renderOptions(): void {
    const wasOpen = popover.getAttribute('aria-hidden') === 'false';
    const highlightedDatabase = getHighlightedOption()?.dataset.value;
    // Réouvrir via Basecoat recalcule les options visibles et leur ordre de navigation.
    picker.close?.();
    const orderedDatabases = [
      ...databases.filter(database => favorites.has(database)),
      ...databases.filter(database => !favorites.has(database)),
    ];
    const orderedOptions = orderedDatabases.map(createOption);
    options.replaceChildren(...orderedOptions);
    search.disabled = databases.length === 0;
    if (!wasOpen || search.disabled) {
      picker.refresh?.();
      return;
    }

    search.click();
    // Basecoat met à jour la surbrillance au survol. On garde ainsi la même base après le tri.
    const highlighted = orderedOptions.find(option => option.dataset.value === highlightedDatabase);
    highlighted?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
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
  picker.addEventListener('keydown', event => {
    if (!saveFavorite || event.target !== search || event.key !== 'Enter' || !event.altKey) return;
    if (event.ctrlKey || event.shiftKey || event.metaKey || event.isComposing) return;
    if (popover.getAttribute('aria-hidden') !== 'false') return;

    // Intercepter le raccourci avant que Basecoat ne traite Entrée comme une sélection.
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;

    getHighlightedOption()?.querySelector<HTMLButtonElement>('.tables-database-star')?.click();
  }, { capture: true });
  options.addEventListener('mousedown', event => event.preventDefault());

  return {
    close,
    input: search,
    setDatabases(nextDatabases: string[], favoriteDatabases?: string[]) {
      databases = nextDatabases;
      if (favoriteDatabases) favorites = new Set(favoriteDatabases);
      renderOptions();
    },
    setFavorite(database: string, favorite: boolean) {
      if (favorites.has(database) === favorite) return;

      if (favorite) favorites.add(database);
      else favorites.delete(database);
      renderOptions();
    },
    setSelection(database: string) {
      selected = database;
      close();
    },
  };
}
