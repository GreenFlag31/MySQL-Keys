/// <reference lib="dom" />

export function updateStatus(element: HTMLElement, text: string, error = false): void {
  element.textContent = text;
  element.hidden = !text;
  element.dataset.state = error ? 'error' : '';
}
