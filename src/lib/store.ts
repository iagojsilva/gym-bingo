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
