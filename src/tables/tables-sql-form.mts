/// <reference lib="dom" />

export function submitSqlOnShortcut(event: KeyboardEvent, form: HTMLFormElement, run: HTMLButtonElement): void {
  if (event.key !== 'Enter' || !event.ctrlKey || event.defaultPrevented || event.isComposing) return;
  if (event.shiftKey || event.altKey || event.metaKey) return;

  event.preventDefault();
  if (!event.repeat && !run.disabled) form.requestSubmit(run);
}
