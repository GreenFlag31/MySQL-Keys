import { uiIcon, type IconName } from './icons-view';

export function dialogHeading(icon: IconName, content: string): string {
  return `<header class="dialog-heading">
    <span class="dialog-heading-icon">${uiIcon(icon)}</span>
    <div>${content}</div>
  </header>`;
}
