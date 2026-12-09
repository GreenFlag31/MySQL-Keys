import type { Memento } from 'vscode';
import type { Environment, EnvironmentId } from './environment-interfaces';
import { environmentSchema } from './environment-validation';

const DEFAULT_ENVIRONMENTS: Environment[] = [
  { id: 'DEV', name: 'DEV', color: 'green', readOnly: false },
  { id: 'ACC', name: 'ACC', color: 'yellow', readOnly: false },
  { id: 'PROD', name: 'PROD', color: 'red', readOnly: true },
];

const ENVIRONMENT_KEY_PREFIX = 'mysqlConnection.environment.';

export function createEnvironmentSettings(storage: Memento) {
  const environments = new Map<EnvironmentId, Environment>();

  function reload(): Environment[] {
    for (const environment of DEFAULT_ENVIRONMENTS) {
      // L'identifiant reste stable après un renommage, par exemple ACC → Staging.
      const stored = environmentSchema.safeParse(storage.get(ENVIRONMENT_KEY_PREFIX + environment.id));
      const current = stored.success && stored.data.id === environment.id ? stored.data : environment;
      environments.set(environment.id, current);
    }
    return [...environments.values()];
  }

  reload();

  return {
    reload,
    get: (id: EnvironmentId) => environments.get(id)!,
    async save(environment: Environment): Promise<void> {
      await storage.update(ENVIRONMENT_KEY_PREFIX + environment.id, environment);
      environments.set(environment.id, environment);
    },
  };
}
