type Entry<T> = { value: T; expiresAt: number };

export class MemoryCache {
  private store = new Map<string, Entry<unknown>>();

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number) {
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async dedupe<T>(key: string, ttlMs: number, factory: () => Promise<T>) {
    if (ttlMs <= 0) return { value: await factory(), cached: false };
    const cached = this.get<T>(key);
    if (cached) return { value: cached, cached: true };
    const value = await factory();
    this.set(key, value, ttlMs);
    return { value, cached: false };
  }
}

export const cache = new MemoryCache();
