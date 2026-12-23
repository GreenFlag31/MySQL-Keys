/// <reference lib="dom" />

import type { ConnectionDetails, SavedConnection } from './connection-interfaces.js';

export function initializeConnectionFields(form: HTMLFormElement, choosePrivateKey: () => void) {
  const tabs = Array.from(form.querySelectorAll<HTMLButtonElement>('[data-connection-tab]'));
  const panels = Array.from(form.querySelectorAll<HTMLElement>('[data-connection-panel]'));
  const enableSsh = form.querySelector<HTMLInputElement>('[name="useSshTunnel"]')!;
  const sshFields = form.querySelector<HTMLFieldSetElement>('.ssh-fields')!;
  const sshIndicator = form.querySelector<HTMLElement>('.ssh-tab-indicator')!;
  const keyPath = form.querySelector<HTMLInputElement>('[name="sshPrivateKeyPath"]')!;
  const passphrase = form.querySelector<HTMLInputElement>('[name="sshPassphrase"]')!;
  const changePassphrase = form.querySelector<HTMLInputElement>('[name="changeSshPassphrase"]');
  const changePassphraseLabel = changePassphrase?.closest('label');

  function showTab(tab: string): void {
    for (const button of tabs) button.dataset.active = String(button.dataset.connectionTab === tab);
    for (const panel of panels) panel.dataset.active = String(panel.dataset.connectionPanel === tab);
  }

  function updateTunnelState(): void {
    sshFields.disabled = !enableSsh.checked;
    sshIndicator.hidden = !enableSsh.checked;
  }

  function updatePassphraseState(): void {
    if (!changePassphrase) return;

    passphrase.disabled = !changePassphrase.checked;
    passphrase.placeholder = changePassphrase.checked ? 'Leave empty for no passphrase' : 'Saved passphrase';
    if (changePassphrase.checked) passphrase.focus();
    else passphrase.value = '';
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => showTab(tab.dataset.connectionTab!));
  }
  enableSsh.addEventListener('change', updateTunnelState);
  changePassphrase?.addEventListener('change', updatePassphraseState);
  form.querySelector('[data-choose-private-key]')!.addEventListener('click', choosePrivateKey);

  return {
    reset(tunnel?: SavedConnection['sshTunnel']) {
      enableSsh.checked = Boolean(tunnel);
      if (tunnel) {
        (form.elements.namedItem('sshHost') as HTMLInputElement).value = tunnel.host;
        (form.elements.namedItem('sshPort') as HTMLInputElement).value = String(tunnel.port);
        (form.elements.namedItem('sshUser') as HTMLInputElement).value = tunnel.user;
        keyPath.value = tunnel.privateKeyPath;
      }

      if (changePassphraseLabel) {
        changePassphraseLabel.hidden = !tunnel;
        passphrase.disabled = Boolean(tunnel);
        passphrase.placeholder = tunnel ? 'Saved passphrase' : '';
      }

      updateTunnelState();
      showTab('database');
    },
    setPrivateKeyPath(path: string) {
      keyPath.value = path;
    },
    /**
     * Switch tabs if the invalid field is hidden so the browser can show the error.
     */
    validate(): boolean {
      const invalid = form.querySelector<HTMLInputElement | HTMLSelectElement>('input:invalid, select:invalid');
      if (!invalid) return true;

      const tab = invalid.closest<HTMLElement>('[data-connection-panel]')?.dataset.connectionPanel;
      if (tab) showTab(tab);
      return invalid.reportValidity();
    },
    /**
     * Keep the saved SSH passphrase if the field is disabled. Save an empty string to clear it.
     */
    read(values: FormData): ConnectionDetails {
      return {
        label: String(values.get('label') ?? ''),
        environment: values.get('environment') as ConnectionDetails['environment'],
        host: String(values.get('host') ?? ''),
        port: Number(values.get('port')),
        user: String(values.get('user') ?? ''),
        database: String(values.get('database') ?? ''),
        sshTunnel: enableSsh.checked ? {
          host: String(values.get('sshHost') ?? ''),
          port: Number(values.get('sshPort')),
          user: String(values.get('sshUser') ?? ''),
          privateKeyPath: keyPath.value,
          passphrase: passphrase.disabled ? undefined : passphrase.value,
        } : undefined,
      };
    },
  };
}
