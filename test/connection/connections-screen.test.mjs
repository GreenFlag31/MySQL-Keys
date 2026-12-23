import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  listSavedConnections,
  loadConnection,
  PROFILE_KEY_PREFIX,
  storeConnection,
  updateConnection,
} from '../../out/connection/connection-service.js';

const id = 'a'.repeat(64);
const details = {
  label: 'Reporting',
  environment: 'DEV',
  host: 'mysql.example.test',
  port: 3306,
  user: 'reporting',
  database: 'sales',
};

function createSecretStorage() {
  const values = new Map();
  return {
    async get(key) {
      return values.get(key);
    },
    async keys() {
      return [...values.keys()];
    },
    async store(key, value) {
      values.set(key, value);
    },
  };
}

describe('Connections screen', () => {
  it('should keep saved credentials when editing a profile and allow clearing its password', async () => {
    const secrets = createSecretStorage();
    const tunnel = {
      host: 'ssh.example.test',
      port: 22,
      user: 'reporting',
      privateKeyPath: 'test-key',
    };
    const tls = { caPath: 'test-ca.pem' };
    await storeConnection(secrets, {
      ...details,
      password: 'test-password',
      sshTunnel: { ...tunnel, passphrase: 'test-passphrase' },
      tls,
    }, id);

    const updatedDetails = { ...details, label: 'Sales reporting', sshTunnel: tunnel };
    const request = { type: 'update-connection', id, ...updatedDetails };
    const summary = await updateConnection(secrets, request);

    assert.deepEqual(summary, { id, ...updatedDetails });
    assert.deepEqual(await loadConnection(secrets, id), {
      id,
      ...updatedDetails,
      password: 'test-password',
      sshTunnel: { ...tunnel, passphrase: 'test-passphrase' },
      tls,
    });

    await updateConnection(secrets, { ...request, password: '' });
    assert.equal((await loadConnection(secrets, id)).password, '');
  });

  it('should list saved connections even when some profiles are invalid', async () => {
    const secrets = createSecretStorage();
    await secrets.store(PROFILE_KEY_PREFIX + 'b'.repeat(64), '{');
    await secrets.store(PROFILE_KEY_PREFIX + 'c'.repeat(64), JSON.stringify({
      id, ...details, password: 'test-password',
    }));
    await storeConnection(secrets, { ...details, password: 'test-password' }, id);

    assert.deepEqual(await listSavedConnections(secrets), [{ id, ...details }]);
  });
});
