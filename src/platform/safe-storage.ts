/** The parts of the Web Storage API (`localStorage`) the platform uses. */
export type StorageBackend = Pick<
  Storage,
  'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'
>;

/** A string key-value store that never throws. */
export interface SafeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
}

/** `window.localStorage`, or `undefined` where reading it throws (some private modes). */
export function browserStorage(): StorageBackend | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/**
 * Wraps a storage backend so play continues when it is missing or throws
 * (private mode, quota, disabled storage). On the first failure it copies what
 * it can read into memory and keeps going there for the rest of the session.
 */
export function createSafeStorage(backend?: StorageBackend): SafeStorage {
  const memory = new Map<string, string>();
  let live = backend;

  const backendKeys = (source: StorageBackend) => {
    const keys: string[] = [];
    for (let i = 0; i < source.length; i++) {
      const key = source.key(i);
      if (key !== null) keys.push(key);
    }
    return keys;
  };

  const fallBack = (source: StorageBackend) => {
    live = undefined;
    try {
      for (const key of backendKeys(source)) {
        const value = source.getItem(key);
        if (value !== null) memory.set(key, value);
      }
    } catch {
      // Unreadable: start from an empty memory store.
    }
  };

  /** Runs `action` on the backend; on a throw, falls back to memory and runs `inMemory`. */
  const withBackend = <T>(
    action: (source: StorageBackend) => T,
    inMemory: () => T,
  ): T => {
    if (live) {
      const source = live;
      try {
        return action(source);
      } catch {
        fallBack(source);
      }
    }
    return inMemory();
  };

  return {
    getItem: (key) =>
      withBackend(
        (source) => source.getItem(key),
        () => memory.get(key) ?? null,
      ),
    setItem: (key, value) => {
      withBackend(
        (source) => {
          source.setItem(key, value);
        },
        () => {
          memory.set(key, value);
        },
      );
    },
    removeItem: (key) => {
      withBackend(
        (source) => {
          source.removeItem(key);
        },
        () => {
          memory.delete(key);
        },
      );
    },
    keys: () => withBackend(backendKeys, () => [...memory.keys()]),
  };
}
