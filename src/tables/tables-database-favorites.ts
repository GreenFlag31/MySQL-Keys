import type { Memento } from 'vscode';
import { databaseFavoritesSchema } from './tables-validation';

const FAVORITES_KEY_PREFIX = 'mysqlConnection.databaseFavorites.';

export function createDatabaseFavorites(storage: Memento) {
  function load(profileId: string): string[] {
    const stored = databaseFavoritesSchema.safeParse(storage.get(FAVORITES_KEY_PREFIX + profileId));
    return stored.success ? stored.data : [];
  }

  return {
    load,
    async save(profileId: string, database: string, favorite: boolean): Promise<void> {
      const favorites = new Set(load(profileId));
      if (favorite) favorites.add(database);
      else favorites.delete(database);

      await storage.update(FAVORITES_KEY_PREFIX + profileId, favorites.size ? [...favorites] : undefined);
    },
    async clear(profileId: string): Promise<void> {
      await storage.update(FAVORITES_KEY_PREFIX + profileId, undefined);
    },
  };
}
