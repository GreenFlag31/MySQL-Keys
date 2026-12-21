/// <reference lib="dom" />

export function submitOnCtrlEnter(event: KeyboardEvent, form: HTMLFormElement, submit: HTMLButtonElement): void {
  if (event.key !== 'Enter' || !event.ctrlKey || event.defaultPrevented || event.isComposing) return;
  if (event.shiftKey || event.altKey || event.metaKey) return;

  event.preventDefault();
  if (!event.repeat && !submit.disabled) form.requestSubmit(submit);
}
