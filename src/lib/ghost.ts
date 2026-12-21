import type { BoardId } from "./bingo.ts";

// Empty squares are ghosts. Each one has its own status, like a contact who stopped replying,
// and keeps it: Q on the Gym Alphabet always says the same thing, in the app and on share cards.

/** Short enough for the smallest tiles (Gym Clock on a phone). */
export const GHOST_MAX = 13;

export const GHOST_STATUSES = [
  "left on read",
  "seen ages ago",
  "typing…",
  "out of office",
  "on a break",
  "it's not you",
  "hard to get",
  "won't text",
  "lurking",
  "in hiding",
  "busy, sorry",
  "ghosting you",
  "maybe later",
  "who are you?",
  "boo.",
  "on vacation",
];

function hash(text: string): number {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** The status an empty square shows, e.g. "left on read". Stable per board and square. */
export function ghostStatus(board: BoardId, label: string): string {
  return GHOST_STATUSES[hash(`${board}:${label}`) % GHOST_STATUSES.length];
}
