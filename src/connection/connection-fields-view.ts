export function connectionFields(mode: 'new' | 'edit'): string {
  const editing = mode === 'edit';

  return /* html */ `<fieldset class="connection-fields">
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
  </label>
</fieldset>`;
}
