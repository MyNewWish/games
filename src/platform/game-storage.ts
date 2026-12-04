import type { GameStorage, JsonValue, StorageSchema } from './game-contract';
import type { SafeStorage } from './safe-storage';

/** Keys the platform itself owns, kept apart from every game's namespace. */
export const PLATFORM_PREFIX = 'games-platform:';

const gamePrefix = (gameId: string) => `games:${gameId}:`;
const versionKey = (gameId: string) => `${PLATFORM_PREFIX}schema:${gameId}`;

function parse(raw: string | null): unknown {
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

function gameKeys(store: SafeStorage, gameId: string): string[] {
  const prefix = gamePrefix(gameId);
  return store.keys().filter((key) => key.startsWith(prefix));
}

function removeGameKeys(store: SafeStorage, gameId: string): void {
  for (const key of gameKeys(store, gameId)) store.removeItem(key);
}

/** Removes everything a game saved (used by "Reset progress"). */
export function clearGameData(store: SafeStorage, gameId: string): void {
  removeGameKeys(store, gameId);
  store.removeItem(versionKey(gameId));
}

/** Brings a game's saved data up to `schema.version`, migrating or discarding it. */
function upgrade(store: SafeStorage, gameId: string, schema: StorageSchema) {
  const storedVersion = parse(store.getItem(versionKey(gameId)));
  if (storedVersion === schema.version) return;

  const prefix = gamePrefix(gameId);
  const keys = gameKeys(store, gameId);
  if (keys.length > 0) {
    const saved = Object.fromEntries(
      keys.map((key) => [key.slice(prefix.length), parse(store.getItem(key))]),
    );
    const fromVersion = typeof storedVersion === 'number' ? storedVersion : 0;
    let migrated: Readonly<Record<string, JsonValue>> | undefined;
    try {
      migrated = schema.migrate?.(saved, fromVersion);
    } catch {
      migrated = undefined;
    }
    for (const key of keys) store.removeItem(key);
    for (const [key, value] of Object.entries(migrated ?? {})) {
      store.setItem(prefix + key, JSON.stringify(value));
    }
  }
  store.setItem(versionKey(gameId), JSON.stringify(schema.version));
}

/**
 * The storage handed to one game: JSON values under `games:<id>:`, upgraded
 * to the game's schema version before the game sees them.
 */
export function createGameStorage(
  store: SafeStorage,
  gameId: string,
  schema: StorageSchema = { version: 1 },
): GameStorage {
  upgrade(store, gameId, schema);
  const prefix = gamePrefix(gameId);
  return {
    get: (key) => parse(store.getItem(prefix + key)),
    set: (key, value) => {
      store.setItem(prefix + key, JSON.stringify(value));
    },
    remove: (key) => {
      store.removeItem(prefix + key);
    },
    clear: () => {
      removeGameKeys(store, gameId);
    },
  };
}
