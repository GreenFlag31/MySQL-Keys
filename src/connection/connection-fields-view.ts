export function connectionFields(mode: 'new' | 'edit'): string {
  const editing = mode === 'edit';

  return /* html */ `<fieldset class="connection-fields">
  <div class="connection-tabs">
    <button type="button" class="connection-tab" data-connection-tab="database" data-active="true">
      <span class="connection-tab-icon">▤</span> Database
    </button>
    <button type="button" class="connection-tab" data-connection-tab="ssh" data-active="false">
      <span class="connection-tab-icon">›_</span> SSH Tunnel
      <span class="ssh-tab-indicator" title="SSH tunnel enabled" hidden></span>
    </button>
  </div>
  <div class="connection-tab-panels">
    <div class="connection-tab-panel" data-connection-panel="database" data-active="true">
      ${databaseFields(mode)}
    </div>
    <div class="connection-tab-panel" data-connection-panel="ssh" data-active="false">
      <label class="ssh-toggle">
        <input name="useSshTunnel" type="checkbox" class="input" role="switch">
        Enable SSH tunnel
      </label>
      <fieldset class="ssh-fields" disabled>
        <div class="server-fields">
          <label>
            SSH host
            <input name="sshHost" class="input" type="text" placeholder="ssh.example.com" spellcheck="false" required>
          </label>
          <label>
            Port
            <input name="sshPort" class="input" type="number" min="1" max="65535" step="1" value="22" required>
          </label>
        </div>
        <label>
          Username
          <input name="sshUser" class="input" type="text" spellcheck="false" required>
        </label>
        <div class="ssh-key-field">
          <label for="${mode}-ssh-key">Private key path</label>
          <div class="ssh-key-controls">
            <input id="${mode}-ssh-key" name="sshPrivateKeyPath" class="input" type="text" placeholder="~/.ssh/id_ed25519" spellcheck="false" required>
            <button type="button" class="btn" data-variant="outline" data-choose-private-key>Browse…</button>
          </div>
        </div>
        <div class="connection-password">
          <label>
            <span>Passphrase <span class="optional">Optional</span></span>
            <input name="sshPassphrase" class="input" type="password"${editing ? ' placeholder="Saved passphrase" disabled' : ''}>
          </label>
          ${editing ? /* html */ `<label class="change-password">
            <input name="changeSshPassphrase" type="checkbox" class="input">
            Change passphrase
          </label>` : ''}
        </div>
      </fieldset>
    </div>
  </div>
</fieldset>`;
}

function databaseFields(mode: 'new' | 'edit'): string {
  const editing = mode === 'edit';

  return /* html */ `
  <div class="profile-fields">
    <label>
      Connection name
      <input name="label" class="input" type="text" placeholder="e.g. Inventory" spellcheck="false" required>
    </label>
    <div class="environment-field">
      <label for="${mode}-environment">Environment</label>
      <div class="environment-controls">
        <select id="${mode}-environment" name="environment" class="select" required></select>
        <button data-edit-environment type="button" class="btn" data-variant="outline" data-size="icon" title="Edit selected environment" disabled>⚙</button>
      </div>
    </div>
  </div>
  <div class="server-fields">
    <label>
      Host
      <input name="host" class="input" type="text" placeholder="127.0.0.1" spellcheck="false" required>
    </label>
    <label>
      Port
      <input name="port" class="input" type="number" min="1" max="65535" step="1" value="3306" required>
    </label>
  </div>
  <div class="account-fields">
    <label>
      Username
      <input name="user" class="input" type="text" spellcheck="false" required>
    </label>
    <div class="connection-password">
      <label>
        Password
        <input name="password" class="input" type="password"${editing ? ' placeholder="Saved password" disabled' : ''}>
      </label>
      ${editing ? /* html */ `<label class="change-password">
        <input name="changePassword" type="checkbox" class="input">
        Change password
      </label>` : ''}
    </div>
  </div>
  <label>
    <span>Database <span class="optional">Optional</span></span>
    <input name="database" class="input" type="text" spellcheck="false">
  </label>`;
}
