/// <reference lib="dom" />

/**
 * Open a menu at the pointer or row anchor and keep it within the webview.
 */
export function initializeContextMenu(menu: HTMLElement) {
  const buttons = Array.from(menu.querySelectorAll('button'));

  menu.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;

    const actions = buttons.filter(button => !button.disabled);
    const current = actions.findIndex(button => button === event.target);
    if (current < 0) return;

    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    actions[(current + step + actions.length) % actions.length].focus({ preventScroll: true });
  });

  return (x: number, y: number, focusFirst: boolean): void => {
    if (!menu.matches(':popover-open')) menu.showPopover();

    menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - menu.offsetWidth - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - menu.offsetHeight - 4))}px`;

    if (focusFirst) buttons.find(button => !button.disabled)?.focus({ preventScroll: true });
  };
}
