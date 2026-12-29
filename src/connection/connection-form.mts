/// <reference lib="dom" />

import { initializeEnvironments } from '../environments/environment-editor.mjs';
import { initializeConnectionImport } from '../import/connection-import.mjs';
import { initializeRefreshedTime } from '../results/results-refreshed-time.mjs';
import { initializeTables } from '../tables/tables-browser.mjs';
import { updateStatus } from '../tables/tables-feedback.mjs';
import { createConnectionCard } from './connection-cards.mjs';
import { initializeConnectionDeleteDialog } from './connection-delete-dialog.mjs';
import { initializeConnectionEditor } from './connection-editor.mjs';
import { initializeConnectionFields } from './connection-fields.mjs';
import type { ConnectionProfileAction, ConnectionReply, ConnectionWebviewApi, SavedConnection } from './connection-interfaces.js';

declare function acquireVsCodeApi(): ConnectionWebviewApi;

const NUMBER_FORMAT = new Intl.NumberFormat();

/**
 * Catch F4 here because VS Code uses it for search results too.
 * After clicking a form tab, the user can start navigating with the arrow keys.
 */
function initializeConnectionForm(): void {
  const screen = document.getElementById('connection-screen')!;
  const form = document.querySelector<HTMLFormElement>('#connection-form')!;
  const fields = form.querySelector('fieldset')!;
  const submitButton = document.querySelector<HTMLButtonElement>('#connection-submit')!;
  const importButton = document.querySelector<HTMLButtonElement>('#connection-import-open')!;
  const addFeedback = document.getElementById('connection-feedback')!;
  const savedControls = document.querySelector<HTMLFieldSetElement>('#saved-connections-controls')!;
  const savedList = document.getElementById('saved-connections-list')!;
  const savedSummary = document.getElementById('saved-connections-summary')!;
  const savedCount = document.getElementById('saved-connections-count')!;
  const refreshed = initializeRefreshedTime(screen.querySelector<HTMLTimeElement>('#saved-connections-refreshed')!);
  const savedStatus = document.getElementById('saved-connections-status')!;
  const savedFeedback = document.getElementById('saved-connections-feedback')!;
  const navigation = document.getElementById('connection-navigation')!;
  const newTab = document.querySelector<HTMLButtonElement>('#connection-new-tab')!;
  const refresh = document.querySelector<HTMLButtonElement>('#connection-refresh')!;

  refreshed.setVisible(!screen.hidden);
  const vscode = acquireVsCodeApi();
  const environments = initializeEnvironments(environment => vscode.postMessage({ type: 'save-environment', environment }));
  const connectionFields = initializeConnectionFields(form, () => {
    vscode.postMessage({ type: 'choose-private-key', form: 'new' });
  });
  const editor = initializeConnectionEditor(
    request => vscode.postMessage(request),
    () => vscode.postMessage({ type: 'choose-private-key', form: 'edit' }),
    environments.get,
  );
  const receiveImportReply = initializeConnectionImport(importButton, request => vscode.postMessage(request));
  const savedConnections = new Map<string, SavedConnection>();
  let pending: 'add' | 'connect' | 'disconnect' | 'delete' | 'refresh' | undefined;
  let activeProfile: Pick<SavedConnection, 'id' | 'environment'> | undefined;

  const deletion = initializeConnectionDeleteDialog(id => {
    if (pending) return false;

    setPending('delete');
    updateStatus(savedFeedback, '');
    vscode.postMessage({ type: 'delete-connection', id });
    return true;
  });

  const tables = initializeTables(
    message => vscode.postMessage(message),
    visible => {
      screen.hidden = !visible;
      refreshed.setVisible(visible);
      if (visible) {
        savedList.querySelector<HTMLButtonElement>('[data-active="true"] .saved-connection-action')?.focus({ preventScroll: true });
      }
    },
    text => vscode.postMessage({ type: 'copy-json', text }),
  );

  function setPending(operation?: typeof pending): void {
    pending = operation;
    fields.disabled = savedControls.disabled = submitButton.disabled = refresh.disabled = importButton.disabled = Boolean(operation);
  }

  function loadConnectionSettings(initialWebviewLoad = false): void {
    if (pending) return;

    setPending('refresh');
    updateStatus(savedStatus, 'Loading saved connections…');
    updateStatus(savedFeedback, '');
    vscode.postMessage({ type: 'load-connection-settings', initialWebviewLoad });
  }

  function renderSavedConnections(): void {
    const sortedProfiles = [...savedConnections.values()].sort((first, second) => first.label.localeCompare(second.label));
    const cards = sortedProfiles.flatMap(profile => {
      const environment = environments.get(profile.environment);
      if (!environment) return [];

      return [createConnectionCard(profile, environment, profile.id === activeProfile?.id, {
        open: profile => connectSaved(profile.id, profile.label),
        edit: editor.open,
        disconnect,
        remove: candidate => {
          if (!pending) deletion.open(candidate, environment, candidate.id === activeProfile?.id);
        },
      })];
    });
    savedList.replaceChildren(...cards);
    savedCount.textContent = `Total ${NUMBER_FORMAT.format(savedConnections.size)}`;
    if (cards.length) savedStatus.hidden = true;
  }

  function clearActiveConnection(): void {
    activeProfile = undefined;
    navigation.hidden = true;
    environments.setActive();
    tables.setEnvironment();
    tables.reset();
    renderSavedConnections();
  }

  function openProfileAction({ type, id }: ConnectionProfileAction): void {
    const profile = savedConnections.get(id);
    if (!profile) {
      updateStatus(savedFeedback, 'This saved connection could not be found.', true);
      return;
    }

    if (type === 'edit') {
      editor.open(profile);
      return;
    }

    const environment = environments.get(profile.environment);
    if (environment) deletion.open(profile, environment, id === activeProfile?.id);
  }

  function connectSaved(id: string, label?: string): void {
    if (pending) return;
    if (id === activeProfile?.id) {
      tables.show();
      return;
    }

    setPending('connect');
    updateStatus(addFeedback, '');
    updateStatus(savedFeedback, label ? `Connecting to ${label}…` : 'Connecting…');
    vscode.postMessage({ type: 'connect-saved', id });
  }

  function disconnect(): void {
    if (pending || !activeProfile) return;

    setPending('disconnect');
    updateStatus(savedFeedback, 'Disconnecting…');
    vscode.postMessage({ type: 'disconnect' });
  }

  newTab.addEventListener('click', () => vscode.postMessage({ type: 'open-new-tab' }));
  refresh.addEventListener('click', () => loadConnectionSettings());

  document.addEventListener('keydown', event => {
    if (event.key !== 'F4' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    if (event.defaultPrevented || event.isComposing || screen.hidden) return;
    if (event.shiftKey || event.altKey || event.metaKey) return;
    if (document.querySelector('dialog:modal')) return;

    if (event.key === 'F4') {
      if (event.ctrlKey) return;

      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) refresh.click();
      return;
    }

    const focused = document.activeElement;
    if (!focused || pending) return;

    const navigationStart = focused === document.body || (fields.contains(focused) && focused.matches('[data-connection-tab]'));
    const down = event.key === 'ArrowDown';
    const step = down ? 1 : -1;
    const actions = Array.from(savedList.querySelectorAll<HTMLButtonElement>('.saved-connection-action'));
    let next: HTMLElement | undefined;

    if (event.ctrlKey) {
      const activeTab = fields.querySelector('[data-connection-panel][data-active="true"]')!;
      const inputs = Array.from(activeTab.querySelectorAll<HTMLElement>('input:enabled, select:enabled'));
      const formStops = [...inputs, submitButton, importButton];
      const current = formStops.findIndex(control => control === focused);
      if (current >= 0) next = [...formStops, actions[0]][current + step];
      else if (!down && savedList.contains(focused)) next = formStops.at(-1);
      else if (down && navigationStart) next = formStops[0];
    } else {
      const current = actions.findIndex(action => action === focused);
      if (current >= 0) next = actions[current + step];
      else if (navigationStart) next = down ? actions[0] : actions.at(-1);
    }
    if (!next) return;

    event.preventDefault();
    next.focus();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (pending || !connectionFields.validate()) return;

    const values = new FormData(form);
    const details = connectionFields.read(values);
    setPending('add');
    updateStatus(savedFeedback, '');
    updateStatus(addFeedback, 'Connecting…');
    vscode.postMessage({
      type: 'save-and-connect',
      ...details,
      password: String(values.get('password') ?? ''),
    });
  });

  /**
   * Resume keyboard navigation when VS Code reactivates the tab.
   * Reuse the focused control if the webview retained it.
   */
  function restoreFocus(): void {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused !== document.body && focused !== document.documentElement) {
      focused.focus({ preventScroll: true });
      return;
    }
    if (document.querySelector('dialog:modal')) return;

    if (screen.hidden) tables.restoreFocus();
    else document.body.focus({ preventScroll: true });
  }

  window.addEventListener('message', ({ data }: MessageEvent<ConnectionReply>) => {
    if (!data) return;

    switch (data.type) {
      case 'connection-settings-loaded':
        environments.load(data.environments);
        editor.refreshEnvironmentBadge();
        if (data.connections) {
          savedConnections.clear();
          for (const profile of data.connections) savedConnections.set(profile.id, profile);
          refreshed.set(Date.now());
          savedSummary.hidden = false;
        }

        if (data.activeProfileRemoved) {
          clearActiveConnection();
          updateStatus(savedFeedback, 'The active connection was disconnected because its saved profile was removed.');
        } else {
          if (activeProfile) tables.setEnvironment(environments.get(activeProfile.environment));
          renderSavedConnections();
        }

        setPending();
        if (data.connections) updateStatus(savedStatus, savedConnections.size ? '' : 'No saved connections yet.');
        else updateStatus(savedStatus, 'Could not load saved connections.', true);

        if (data.profileAction && data.connections) {
          openProfileAction(data.profileAction);
        } else if (data.autoConnectProfileId) {
          connectSaved(data.autoConnectProfileId, savedConnections.get(data.autoConnectProfileId)?.label);
        }
        break;
      case 'environment-saved':
        environments.saved(data.environment);
        editor.refreshEnvironmentBadge();
        renderSavedConnections();
        if (data.environment.id === activeProfile?.environment) tables.setEnvironment(data.environment);
        break;
      case 'environment-save-error':
        environments.saveError(data.text);
        break;
      case 'connection-saved':
        form.reset();
        connectionFields.reset();
        savedConnections.set(data.connection.id, data.connection);
        renderSavedConnections();
        break;
      case 'connections-imported': {
        receiveImportReply(data);
        const count = data.connections.length;
        if (!count) break;

        for (const profile of data.connections) savedConnections.set(profile.id, profile);
        renderSavedConnections();
        updateStatus(savedFeedback, `Imported ${count} connection${count === 1 ? '' : 's'}.`);
        break;
      }
      case 'connection-import-preview':
      case 'connection-import-error':
        receiveImportReply(data);
        break;
      case 'connection-updated':
        savedConnections.set(data.connection.id, data.connection);
        renderSavedConnections();
        editor.saved();
        break;
      case 'connection-update-error':
        editor.saveError(data.text);
        break;
      case 'private-key-selected':
        if (data.form === 'new') connectionFields.setPrivateKeyPath(data.path);
        else editor.setPrivateKeyPath(data.path);
        break;
      case 'connection-deleted':
        deletion.deleted();
        savedConnections.delete(data.id);
        if (!savedConnections.size) updateStatus(savedStatus, 'No saved connections yet.');
        if (data.id === activeProfile?.id) clearActiveConnection();
        else renderSavedConnections();
        setPending();
        (savedList.querySelector<HTMLButtonElement>('.saved-connection-action') ?? refresh).focus({ preventScroll: true });
        break;
      case 'connection-delete-error':
        setPending();
        deletion.failed(data.text);
        break;
      case 'connected':
        activeProfile = data;
        navigation.hidden = false;
        environments.setActive(data.environment);
        tables.setEnvironment(environments.get(data.environment));
        setPending();
        updateStatus(addFeedback, '');
        updateStatus(savedFeedback, '');
        renderSavedConnections();
        tables.start(data.database, data.favoriteDatabases);
        break;
      case 'connection-target-changed':
        tables.setConnectionTitle(data.title);
        break;
      case 'restore-focus':
        restoreFocus();
        break;
      case 'disconnected':
        clearActiveConnection();
        if (pending === 'connect' || pending === 'add') break;

        setPending();
        updateStatus(savedFeedback, '');
        break;
      case 'connect-error':
        updateStatus(pending === 'add' ? addFeedback : savedFeedback, data.text, true);
        setPending();
        break;
      case 'connection-lost':
        clearActiveConnection();
        setPending();
        updateStatus(savedFeedback, 'The connection to the server was lost.', true);
        break;
      case 'json-copied':
        tables.copied(data.success);
        break;
      default:
        tables.receive(data);
    }
  });

  window.addEventListener('load', () => {
    document.body.tabIndex = -1;
    document.body.focus({ preventScroll: true });
    loadConnectionSettings(true);
  }, { once: true });
}

initializeConnectionForm();
