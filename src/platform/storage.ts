import type { KeyValueStore } from '../core/save';

/** Stockage local tolérant aux navigations privées et aux quotas. */
export function browserStore(): KeyValueStore {
  const mem = new Map<string, string>();
  const ls = ((): Storage | null => {
    try {
      const s = window.localStorage;
      s.setItem('kevfront.test', '1');
      s.removeItem('kevfront.test');
      return s;
    } catch {
      return null;
    }
  })();
  return {
    getItem: (k) => (ls ? ls.getItem(k) : (mem.get(k) ?? null)),
    setItem: (k, v) => (ls ? ls.setItem(k, v) : void mem.set(k, v)),
    removeItem: (k) => (ls ? ls.removeItem(k) : void mem.delete(k)),
  };
}
