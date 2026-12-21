import "server-only";
import { store } from "./store.ts";

// A small log of sign-ins and failures, kept in the store for two weeks. Vercel's free plan
// keeps runtime logs for one hour only, which is too short to look into a user's report.
// Entries hold what happened and when, never workouts, names, user ids or tokens.

export const EVENTS_KEY = "log:events";
/** Shares are reported by the browser, so they get their own list: fake ones can't push errors out. */
export const SHARES_KEY = "log:shares";
const MAX_EVENTS = 500;
const EVENTS_TTL = 14 * 24 * 3600;

export type EventKind =
  | "signin_ok"
  | "signin_error"
  | "first_sync_start"
  | "first_sync_ok"
  | "data_error"
  | "refresh_error"
  | "share";

export interface AppEvent {
  /** ISO time. */
  t: string;
  kind: EventKind;
  /** Short reason, e.g. "token", "busy" or an error message. */
  detail?: string;
  /** HTTP status from Hevy, when there was one. */
  status?: number;
  /** How long the step took, in ms. */
  ms?: number;
}

/** Record an event. Never throws: logging must not break the request it describes. */
export async function logEvent(kind: EventKind, fields: Omit<AppEvent, "t" | "kind"> = {}): Promise<void> {
  const key = kind === "share" ? SHARES_KEY : EVENTS_KEY;
  const event: AppEvent = { t: new Date().toISOString(), kind, ...fields };
  if (event.detail) event.detail = event.detail.slice(0, 200);
  try {
    await store().push(key, event, MAX_EVENTS, EVENTS_TTL);
  } catch (e) {
    console.error("event log failed", e instanceof Error ? e.message : e);
  }
}

/** Short text for an error, for `detail`. */
export function describe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
