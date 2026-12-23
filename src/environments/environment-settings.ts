import type { Memento } from 'vscode';
import type { Environment, EnvironmentId } from './environment-interfaces';
import { environmentSchema } from './environment-validation';

const DEFAULT_ENVIRONMENTS: Record<EnvironmentId, Environment> = {
  DEV: { id: 'DEV', name: 'DEV', color: 'green', readOnly: false },
  ACC: { id: 'ACC', name: 'ACC', color: 'yellow', readOnly: false },
  PROD: { id: 'PROD', name: 'PROD', color: 'red', readOnly: true },
};

const ENVIRONMENT_KEY_PREFIX = 'mysqlConnection.environment.';

export function createEnvironmentSettings(storage: Memento) {
  /**
   * Reads shared settings each time so open tabs see changes to read-only mode.
   * The ID stays `ACC`, for example, when its display name changes to Staging.
   */
  function get(id: EnvironmentId): Environment {
    const stored = environmentSchema.safeParse(storage.get(ENVIRONMENT_KEY_PREFIX + id));
    return stored.success && stored.data.id === id ? stored.data : DEFAULT_ENVIRONMENTS[id];
  }

  return {
    get,
    list: () => Object.values(DEFAULT_ENVIRONMENTS).map(({ id }) => get(id)),
    async save(environment: Environment): Promise<void> {
      await storage.update(ENVIRONMENT_KEY_PREFIX + environment.id, environment);
    },
  };
}
