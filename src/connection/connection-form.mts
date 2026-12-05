/// <reference lib="dom" />

import type { ConnectionReply, ConnectionRequest } from './connection-interfaces.js';

declare function acquireVsCodeApi(): { postMessage(message: ConnectionRequest): void };

type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'disconnecting' | 'error';

function initializeConnectionForm(): void {
  const form = document.querySelector<HTMLFormElement>('#connection-form');
  const fields = form?.querySelector('fieldset');
  const submitButton = form?.querySelector('button');
  const feedback = form?.querySelector('#connection-feedback');
  const password = form?.querySelector<HTMLInputElement>('#password');

  if (!form || !fields || !submitButton || !feedback || !password) {
    return;
  }

  const vscode = acquireVsCodeApi();
  let state: ConnectionState = 'disconnected';

  const updateFeedback = (nextState: ConnectionState, text: string) => {
    state = nextState;
    const pending = state === 'connecting' || state === 'disconnecting';
    const connected = state === 'connected';

    fields.disabled = pending || connected;
    submitButton.disabled = pending;
    submitButton.textContent = connected || state === 'disconnecting' ? 'Disconnect' : 'Connect';
    feedback.setAttribute('data-state', state);
    feedback.textContent = text;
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
    updateFeedback('connecting', 'Connecting…');
    vscode.postMessage({
      type: 'connect',
      host: String(values.get('host') ?? ''),
      port: Number(values.get('port')),
      user: String(values.get('user') ?? ''),
      password: String(values.get('password') ?? ''),
      database: String(values.get('database') ?? ''),
    });
  });

  window.addEventListener('message', ({ data }: MessageEvent<ConnectionReply>) => {
    switch (data?.type) {
      case 'connected':
        password.value = '';
        updateFeedback('connected', 'Connected');
        break;
      case 'disconnected':
        updateFeedback('disconnected', 'Not connected');
        break;
      case 'error':
        updateFeedback('error', data.text);
        break;
    }
  });

  submitButton.disabled = false;
}

initializeConnectionForm();
