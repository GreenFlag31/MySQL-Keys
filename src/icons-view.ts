const icons = {
  delete: '<path d="M4.5 7h15M9 7V4h6v3m2.5 0-.8 13H7.3L6.5 7m3.5 3.5v5m4-5v5"/>',
  disconnect: '<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5m5-12 4 4-4 4m4-4H9"/>',
  edit: '<path d="m13.5 6.5 4 4M4 20l4.5-1 11-11a1.4 1.4 0 0 0 0-2l-2-2a1.4 1.4 0 0 0-2 0l-11 11L4 20Z"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17m-11 0v10m-6-5h17"/>',
};

export function uiIcon(name: keyof typeof icons): string {
  return /* html */ `<svg class="ui-icon" data-icon="${name}" width="16" height="16" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}
