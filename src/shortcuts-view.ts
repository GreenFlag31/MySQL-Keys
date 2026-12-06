export function shortcutKeys(...keys: string[]): string {
  return /* html */ `<span class="shortcut-keys">${keys.map(key => `<kbd class="kbd">${key}</kbd>`).join('')}</span>`;
}

export function shortcut(label: string, ...keys: string[]): string {
  return /* html */ `<span class="shortcut">${shortcutKeys(...keys)}<span>${label}</span></span>`;
}
