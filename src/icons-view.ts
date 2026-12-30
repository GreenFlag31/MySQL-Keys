const icons = {
  add: '<path d="M12 5v14M5 12h14"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6"/>',
  connect: '<path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5m-2-12 4 4-4 4m4-4H4"/>',
  delete: '<path d="M4.5 7h15M9 7V4h6v3m2.5 0-.8 13H7.3L6.5 7m3.5 3.5v5m4-5v5"/>',
  diagram: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><path d="M6.5 10v7.5H14m-3-3 3 3-3 3"/>',
  disconnect: '<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5m5-12 4 4-4 4m4-4H9"/>',
  edit: '<path d="m13.5 6.5 4 4M4 20l4.5-1 11-11a1.4 1.4 0 0 0 0-2l-2-2a1.4 1.4 0 0 0-2 0l-11 11L4 20Z"/>',
  environment: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4Zm-8.5 8.5L12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5"/>',
  import: '<path d="M12 3v11m-4-4 4 4 4-4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17m-11 0v10m-6-5h17"/>',
};

export type IconName = keyof typeof icons;

export function uiIcon(name: IconName): string {
  return `<svg class="ui-icon" data-icon="${name}" width="16" height="16" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}
