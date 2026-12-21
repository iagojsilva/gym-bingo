import "server-only";
import { store } from "./store.ts";
import { logEvent } from "./events.ts";
import type {
  BingoData,
  SetSummary,
  SetType,
  TemplateLite,
  WeightUnit,
  WorkoutSummary,
} from "./types.ts";

const API = "https://api.hevyapp.com";
const AUTH = "https://hevy.com";

const USER_TTL = 30 * 24 * 60 * 60; // keep a user's summaries for 30 days max
const TEMPLATE_TTL = 24 * 60 * 60;
const RESYNC_AFTER_MS = 2 * 60 * 1000;
// "Sync with Hevy" skips the wait above, but at most this often per user: Hevy's rate limit is
// shared by everyone using this server, so one person can't spend it for all.
const FORCE_MIN_MS = 30 * 1000;
const MAX_WORKOUT_PAGES = 300; // 3,000 workouts; protects the shared rate limit

export class HevyError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// OAuth
// ---------------------------------------------------------------------------

export function oauthConfig() {
  const clientId = process.env.HEVY_CLIENT_ID;
  const clientSecret = process.env.HEVY_CLIENT_SECRET;
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret, redirectUri: `${appUrl}/api/auth/callback` };
}

export function authorizeUrl(clientId: string, redirectUri: string, state: string): string {
  const u = new URL(`${AUTH}/oauth/authorize`);
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  return u.toString();
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  user_id?: string;
  username?: string;
  profile_pic?: string | null;
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(`${AUTH}/api/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
    cache: "no-store",
  });
  if (!res.ok) throw new HevyError(res.status, `Token request failed (${res.status})`);
  return (await res.json()) as TokenResponse;
}

export function exchangeCode(code: string) {
  const cfg = oauthConfig();
  if (!cfg) throw new Error("Hevy OAuth is not configured");
  return tokenRequest({
    grant_type: "authorization_code",
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
  });
}

export function refreshTokens(refreshToken: string) {
  const cfg = oauthConfig();
  if (!cfg) throw new Error("Hevy OAuth is not configured");
  return tokenRequest({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
  });
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

async function get<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new HevyError(res.status, `Hevy API ${res.status} on ${path.split("?")[0]}`);
  return (await res.json()) as T;
}

interface RawSet {
  type?: string;
  reps?: number | null;
  weight_kg?: number | null;
  duration_seconds?: number | null;
}
interface RawWorkout {
  id: string;
  title: string;
  start_time: string;
  exercises: { title: string; exercise_template_id: string; sets: RawSet[] }[];
}
interface RawTemplate {
  id: string;
  title: string;
  primary_muscle_group: string;
  secondary_muscle_groups?: string[];
  equipment: string;
  is_custom: boolean;
}

const SET_TYPES = new Set<SetType>(["normal", "warmup", "dropset", "failure"]);

export function summarize(w: RawWorkout): WorkoutSummary {
  return {
    id: w.id,
    title: w.title,
    start: w.start_time,
    exercises: (w.exercises ?? []).map((e) => ({
      templateId: e.exercise_template_id,
      title: e.title,
      sets: (e.sets ?? []).map(
        (s): SetSummary => ({
          type: SET_TYPES.has(s.type as SetType) ? (s.type as SetType) : "normal",
          reps: s.reps ?? null,
          weightKg: s.weight_kg ?? null,
          durationS: s.duration_seconds ?? null,
        }),
      ),
    })),
  };
}

function lite(t: RawTemplate): TemplateLite {
  return {
    id: t.id,
    title: t.title,
    primary: t.primary_muscle_group,
    secondary: t.secondary_muscle_groups ?? [],
    equipment: t.equipment,
    custom: t.is_custom,
  };
}

async function inBatches<T>(items: number[], size: number, fn: (n: number) => Promise<T>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  }
  return out;
}

async function fetchAllWorkouts(token: string): Promise<WorkoutSummary[]> {
  type Page = { page_count: number; workouts: RawWorkout[] };
  const first = await get<Page>("/v1/workouts?page=1&pageSize=10", token);
  const pages = Math.min(first.page_count, MAX_WORKOUT_PAGES);
  const rest = await inBatches(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) => i + 2),
    4,
    (p) => get<Page>(`/v1/workouts?page=${p}&pageSize=10`, token),
  );
  return [first, ...rest].flatMap((p) => p.workouts.map(summarize));
}

async function applyEvents(token: string, since: string, workouts: WorkoutSummary[]): Promise<WorkoutSummary[]> {
  type Event = { type: "updated"; workout: RawWorkout } | { type: "deleted"; id: string };
  type Page = { page_count: number; events: Event[] };
  const byId = new Map(workouts.map((w) => [w.id, w]));
  const q = encodeURIComponent(since);
  let page = 1;
  let count = 1;
  while (page <= count && page <= MAX_WORKOUT_PAGES) {
    const res = await get<Page>(`/v1/workouts/events?page=${page}&pageSize=10&since=${q}`, token);
    count = res.page_count;
    for (const e of res.events) {
      if (e.type === "deleted") byId.delete(e.id);
      else if (e.type === "updated") byId.set(e.workout.id, summarize(e.workout));
    }
    page++;
  }
  return [...byId.values()];
}

/** Built-in templates are the same for everyone, so they're cached once for all users. */
async function builtinTemplates(token: string): Promise<{ builtin: TemplateLite[]; custom: TemplateLite[] }> {
  const cached = await store().get<TemplateLite[]>("tpl:builtin");
  if (cached) return { builtin: cached, custom: [] };
  type Page = { page_count: number; exercise_templates: RawTemplate[] };
  const first = await get<Page>("/v1/exercise_templates?page=1&pageSize=100", token);
  const rest = await inBatches(
    Array.from({ length: Math.max(0, Math.min(first.page_count, 30) - 1) }, (_, i) => i + 2),
    4,
    (p) => get<Page>(`/v1/exercise_templates?page=${p}&pageSize=100`, token),
  );
  const all = [first, ...rest].flatMap((p) => p.exercise_templates.map(lite));
  const builtin = all.filter((t) => !t.custom);
  await store().set("tpl:builtin", builtin, TEMPLATE_TTL);
  return { builtin, custom: all.filter((t) => t.custom) };
}

async function fetchTemplate(token: string, id: string): Promise<TemplateLite | null> {
  try {
    return lite(await get<RawTemplate>(`/v1/exercise_templates/${encodeURIComponent(id)}`, token));
  } catch (e) {
    if (e instanceof HevyError && e.status === 404) return null;
    throw e;
  }
}

async function weightUnit(token: string): Promise<WeightUnit> {
  try {
    const res = await get<{ data: { weight_unit?: string } }>("/v1/user/info", token);
    return res.data?.weight_unit === "lbs" ? "lbs" : "kg";
  } catch (e) {
    // read-profile scope not granted: default to kg.
    if (e instanceof HevyError && (e.status === 401 || e.status === 403)) return "kg";
    throw e;
  }
}

interface UserRecord {
  workouts: WorkoutSummary[];
  customTemplates: TemplateLite[];
  weightUnit: WeightUnit;
  syncedAt: string;
}

const inflight = new Map<string, Promise<BingoData>>();

export function loadBingoData(
  session: { accessToken: string; userId: string; username: string; profilePic: string | null },
  opts: { force?: boolean } = {},
): Promise<BingoData> {
  const running = inflight.get(session.userId);
  if (running) return running;
  const p = sync(session, opts).finally(() => inflight.delete(session.userId));
  inflight.set(session.userId, p);
  return p;
}

async function sync(
  session: { accessToken: string; userId: string; username: string; profilePic: string | null },
  opts: { force?: boolean },
): Promise<BingoData> {
  const token = session.accessToken;
  const key = `user:${session.userId}`;
  const now = new Date();
  let rec = await store().get<UserRecord>(key);

  if (!rec) {
    // A start with no "ok" or error after it means the function was cut off (e.g. a time limit).
    await logEvent("first_sync_start");
    const [workouts, unit, tpl] = await Promise.all([
      fetchAllWorkouts(token),
      weightUnit(token),
      builtinTemplates(token),
    ]);
    rec = { workouts, weightUnit: unit, customTemplates: tpl.custom, syncedAt: now.toISOString() };
    await logEvent("first_sync_ok", { ms: Date.now() - now.getTime(), detail: `${workouts.length} workouts` });
  } else if (
    (opts.force && now.getTime() - new Date(rec.syncedAt).getTime() > FORCE_MIN_MS) ||
    now.getTime() - new Date(rec.syncedAt).getTime() > RESYNC_AFTER_MS
  ) {
    const since = new Date(new Date(rec.syncedAt).getTime() - 5 * 60 * 1000).toISOString();
    rec = { ...rec, workouts: await applyEvents(token, since, rec.workouts), syncedAt: now.toISOString() };
  }

  const { builtin } = await builtinTemplates(token);
  // Custom exercises used in workouts but unknown to us: fetch them one by one (usually few).
  const known = new Set([...builtin, ...rec.customTemplates].map((t) => t.id));
  const missing = [...new Set(rec.workouts.flatMap((w) => w.exercises.map((e) => e.templateId)))]
    .filter((id) => id && !known.has(id))
    .slice(0, 25);
  if (missing.length) {
    const fetched = (await Promise.all(missing.map((id) => fetchTemplate(token, id)))).filter(
      (t): t is TemplateLite => t !== null,
    );
    rec = { ...rec, customTemplates: [...rec.customTemplates, ...fetched] };
  }

  await store().set(key, rec, USER_TTL);
  return {
    user: { username: session.username, profilePic: session.profilePic, weightUnit: rec.weightUnit },
    workouts: rec.workouts,
    templates: [...builtin, ...rec.customTemplates],
  };
}

export async function forgetUser(userId: string): Promise<void> {
  await store().del(`user:${userId}`);
}
