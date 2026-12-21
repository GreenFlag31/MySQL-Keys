import { uiIcon, type IconName } from './icons-view';

export function dialogHeading(icon: IconName, content: string, { environment = false } = {}): string {
  return `<header class="dialog-heading">
    <span class="dialog-heading-icon">${uiIcon(icon)}</span>
    <div>${content}</div>
    ${environment ? '<span class="badge environment-badge" data-dialog-environment hidden></span>' : ''}
  </header>`;
}
