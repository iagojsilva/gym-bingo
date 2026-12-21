import "server-only";

// Small key-value cache. Hevy's API limit is shared by every user of this server
// (1,000 requests per 5 minutes per IP), so we cache each user's compact summaries
// and only fetch what changed since the last visit.
//
// Default: in-memory (fine for one server / local dev).
// Production on serverless: Upstash Redis, via UPSTASH_REDIS_REST_URL / _TOKEN, or the
// KV_REST_API_URL / KV_REST_API_TOKEN names that Vercel's Upstash integration sets.

export interface Store {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
  /** Add to the front of a list, keep only the newest `max` items, and reset the list's expiry. */
  push<T>(key: string, value: T, max: number, ttlSeconds: number): Promise<void>;
  /** A list's items, newest first. */
  list<T>(key: string): Promise<T[]>;
}

class MemoryStore implements Store {
  private map = new Map<string, { v: unknown; exp: number }>();

  async get<T>(key: string): Promise<T | null> {
    const hit = this.map.get(key);
    if (!hit) return null;
    if (hit.exp < Date.now()) {
      this.map.delete(key);
      return null;
    }
    return hit.v as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.map.set(key, { v: value, exp: Date.now() + ttlSeconds * 1000 });
    if (this.map.size > 5000) {
      const oldest = this.map.keys().next().value;
      if (oldest) this.map.delete(oldest);
    }
  }

  async del(key: string): Promise<void> {
    this.map.delete(key);
  }

  async push<T>(key: string, value: T, max: number, ttlSeconds: number): Promise<void> {
    const items = [value, ...(await this.list<T>(key))].slice(0, max);
    await this.set(key, items, ttlSeconds);
  }

  async list<T>(key: string): Promise<T[]> {
    return (await this.get<T[]>(key)) ?? [];
  }
}

class UpstashStore implements Store {
  constructor(private url: string, private token: string) {}

  private async cmd(args: (string | number)[]): Promise<unknown> {
    const res = await fetch(this.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Cache error ${res.status}`);
    const body = (await res.json()) as { result: unknown };
    return body.result;
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.cmd(["GET", key]);
    return typeof raw === "string" ? (JSON.parse(raw) as T) : null;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    await this.cmd(["SET", key, JSON.stringify(value), "EX", ttlSeconds]);
  }

  async del(key: string): Promise<void> {
    await this.cmd(["DEL", key]);
  }

  async push<T>(key: string, value: T, max: number, ttlSeconds: number): Promise<void> {
    // One round trip for all three commands.
    const res = await fetch(`${this.url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["LPUSH", key, JSON.stringify(value)],
        ["LTRIM", key, 0, max - 1],
        ["EXPIRE", key, ttlSeconds],
      ]),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Cache error ${res.status}`);
  }

  async list<T>(key: string): Promise<T[]> {
    const raw = await this.cmd(["LRANGE", key, 0, -1]);
    return Array.isArray(raw) ? raw.map((item) => JSON.parse(String(item)) as T) : [];
  }
}

const g = globalThis as unknown as { __gbStore?: Store };

export function store(): Store {
  if (!g.__gbStore) {
    const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
    g.__gbStore = url && token ? new UpstashStore(url, token) : new MemoryStore();
  }
  return g.__gbStore;
}
