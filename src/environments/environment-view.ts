import { environmentColorSchema } from './environment-validation';

export function environmentBanner(): string {
  return /* html */ `<div class="environment-banner" data-environment-banner hidden>
  <div class="environment-identity">
    <span class="environment-dot"></span>
    <span class="environment-label">Environment</span>
    <strong data-environment-name></strong>
    <span class="environment-lock" data-environment-lock hidden>🔒 Read-only</span>
  </div>
</div>`;
}

export function environmentDialog(): string {
  const colors = environmentColorSchema.options.map(color => /* html */ `<label class="environment-color-option" data-environment-color="${color}">
    <input type="radio" name="color" value="${color}" required>
    <span>${color}</span>
  </label>`).join('');

  return /* html */ `<dialog id="environment-dialog" class="dialog environment-dialog">
  <form id="environment-form" autocomplete="off">
    <header><h2>Edit environment</h2></header>
    <section>
      <fieldset id="environment-fields">
        <label class="environment-name-field">
          Name
          <input id="environment-name" name="name" class="input" type="text" maxlength="32" spellcheck="false" required>
        </label>
        <fieldset>
          <legend>Color</legend>
          <div class="environment-colors">${colors}</div>
        </fieldset>
        <label class="environment-read-only-field">
          <input name="readOnly" type="checkbox" class="input">
          Read-only
        </label>
      </fieldset>
    </section>
    <footer>
      <p id="environment-feedback" class="feedback" hidden></p>
      <button type="button" class="btn" data-variant="outline" id="environment-cancel">Cancel</button>
      <button type="submit" class="btn">Save changes</button>
    </footer>
  </form>
</dialog>`;
}
