import type { StorageBackend } from '../platform/host';

/** An in-memory stand-in for `localStorage`, for app-level tests. */
export function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  const backend: StorageBackend = {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
  return { backend, items };
}

/** A storage backend where every call throws, like a browser that blocks storage. */
export function throwingStorage(): StorageBackend {
  const fail = () => {
    throw new DOMException('Storage is disabled', 'SecurityError');
  };
  return {
    get length(): number {
      return fail();
    },
    key: fail,
    getItem: fail,
    setItem: fail,
    removeItem: fail,
  };
}
