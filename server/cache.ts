// TTL caches with in-flight de-duplication: concurrent callers for the same key share one upstream
// request, which is what keeps several open tabs on one RapidAPI call per interval.
import { LRUCache } from 'lru-cache';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const store = new LRUCache<string, { value: unknown }>({ max: 5000 });
const inflight = new Map<string, Promise<unknown>>();
export const cacheStats = { hits: 0, misses: 0 };

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit) {
    cacheStats.hits++;
    return hit.value as T;
  }
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;
  cacheStats.misses++;
  const p = load()
    .then((value) => {
      store.set(key, { value }, { ttl: ttlMs });
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

// Aircraft and airport metadata barely changes, so it also survives restarts on disk.
const diskDir = fileURLToPath(new URL('../.cache/', import.meta.url));
mkdirSync(diskDir, { recursive: true });

export async function diskCached<T>(name: string, key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const file = `${diskDir}${name}.json`;
  let db: Record<string, { at: number; value: T }> = {};
  try {
    db = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    /* first run */
  }
  const entry = db[key];
  if (entry && Date.now() - entry.at < ttlMs) return entry.value;
  const value = await cached(`${name}:${key}`, ttlMs, load);
  db[key] = { at: Date.now(), value };
  writeFileSync(file, JSON.stringify(db));
  return value;
}
