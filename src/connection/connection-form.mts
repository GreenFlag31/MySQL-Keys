/// <reference lib="dom" />

import { createConnectionCard } from './connection-cards.mjs';
import { initializeEnvironments } from '../environments/environment-editor.mjs';
import { initializeTables } from '../tables/tables-browser.mjs';
import type { ConnectionReply, ConnectionState, ConnectionWebviewApi, SavedConnection } from './connection-interfaces.js';

declare function acquireVsCodeApi(): ConnectionWebviewApi;

function initializeConnectionForm(): void {
  const screen = document.getElementById('connection-screen');
  const form = document.querySelector<HTMLFormElement>('#connection-form');
  const fields = form?.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select');
  const submitButton = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
  const feedback = form?.querySelector('#connection-feedback');
  const password = form?.querySelector<HTMLInputElement>('#password');
  const savedControls = document.querySelector<HTMLFieldSetElement>('#saved-connections-controls');
  const savedList = document.querySelector('#saved-connections-list');
  const savedStatus = document.querySelector<HTMLElement>('#saved-connections-status');
  const navigation = document.getElementById('connection-navigation');

  if (!screen || !form || !fields || !submitButton || !feedback || !password || !savedControls || !savedList || !savedStatus) {
    return;
  }

  const vscode = acquireVsCodeApi();
  const environments = initializeEnvironments(environment => vscode.postMessage({ type: 'save-environment', environment }));
  const savedConnections = new Map<string, SavedConnection>();
  let state: ConnectionState = 'disconnected';
  let activeProfile: Pick<SavedConnection, 'id' | 'environment'> | undefined;

  const tables = initializeTables(
    message => vscode.postMessage(message),
    visible => {
      screen.hidden = !visible;
      if (visible) savedList.querySelector<HTMLButtonElement>('[data-active="true"]')?.focus();
    },
    text => vscode.postMessage({ type: 'copy-json', text }),
  );

  const updateFeedback = (nextState: ConnectionState, text: string) => {
    state = nextState;
    const pending = state === 'connecting' || state === 'disconnecting';
    const connected = state === 'connected';
    if (navigation) navigation.hidden = !connected;

    for (const field of fields) field.disabled = pending || connected;
    environments.setBusy(pending);
    savedControls.disabled = pending;
    submitButton.disabled = pending;
    submitButton.textContent = connected || state === 'disconnecting' ? 'Disconnect' : 'Save & Connect';
    feedback.setAttribute('data-state', state);
    feedback.textContent = text;
  };

  const openSaved = (profile: SavedConnection) => {
    if (profile.id === activeProfile?.id) {
      tables.show();
      return;
    }

    updateFeedback('connecting', `Connecting to ${profile.label}…`);
    vscode.postMessage({ type: 'connect-saved', id: profile.id });
  };

  const renderSavedConnections = () => {
    const sortedProfiles = [...savedConnections.values()].sort((first, second) => first.label.localeCompare(second.label));
    savedList.replaceChildren(...sortedProfiles.flatMap(profile => {
      const environment = environments.get(profile.environment);
      return environment ? [createConnectionCard(profile, environment, activeProfile?.id, openSaved)] : [];
    }));
    savedStatus.textContent = 'No saved connections yet.';
    savedStatus.hidden = sortedProfiles.length > 0;
  };

  const clearActiveConnection = () => {
    activeProfile = undefined;
    environments.setActive();
    tables.setReadOnly(false);
    tables.reset();
    screen.hidden = false;
    renderSavedConnections();
  };

  form.addEventListener('submit', event => {
    event.preventDefault();

    if (state === 'connected') {
      updateFeedback('disconnecting', 'Disconnecting…');
      vscode.postMessage({ type: 'disconnect' });
      return;
    }

    if (state === 'connecting' || state === 'disconnecting') {
      return;
    }

    const values = new FormData(form);
    updateFeedback('connecting', 'Saving and connecting…');
    vscode.postMessage({
      type: 'save-and-connect',
      label: String(values.get('label') ?? ''),
      environment: values.get('environment') as SavedConnection['environment'],
      host: String(values.get('host') ?? ''),
      port: Number(values.get('port')),
      user: String(values.get('user') ?? ''),
      password: String(values.get('password') ?? ''),
      database: String(values.get('database') ?? ''),
    });
  });

  window.addEventListener('message', ({ data }: MessageEvent<ConnectionReply>) => {
    if (!data) return;

    switch (data.type) {
      case 'environments-loaded':
        environments.load(data.environments);
        renderSavedConnections();
        submitButton.disabled = false;
        break;
      case 'environment-saved':
        environments.saved(data.environment);
        renderSavedConnections();
        if (data.environment.id === activeProfile?.environment) tables.setReadOnly(data.environment.readOnly);
        break;
      case 'environment-save-error':
        environments.saveError(data.text);
        break;
      case 'saved-connections':
        for (const profile of data.connections) savedConnections.set(profile.id, profile);
        renderSavedConnections();
        break;
      case 'saved-connections-error':
        savedStatus.textContent = 'Could not load saved connections.';
        savedStatus.hidden = false;
        break;
      case 'connection-saved':
        savedConnections.set(data.connection.id, data.connection);
        renderSavedConnections();
        break;
      case 'connected':
        password.value = '';
        activeProfile = data;
        environments.setActive(data.environment);
        tables.setReadOnly(environments.get(data.environment)?.readOnly ?? false);
        updateFeedback('connected', `Connected to ${data.label}`);
        renderSavedConnections();
        tables.start(data.database);
        break;
      case 'disconnected':
        clearActiveConnection();
        updateFeedback('disconnected', 'Not connected');
        break;
      case 'connect-error':
        if (state === 'connecting') updateFeedback('error', data.text);
        break;
      case 'connection-lost':
        clearActiveConnection();
        updateFeedback('error', 'The connection to the server was lost.');
        break;
      case 'json-copied':
        tables.copied(data.success);
        break;
      default:
        tables.receive(data);
    }
  });

  vscode.postMessage({ type: 'list-environments' });
  vscode.postMessage({ type: 'list-saved' });
}

initializeConnectionForm();
