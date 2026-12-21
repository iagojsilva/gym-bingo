import { BOARD_META, type BoardId } from "./bingo.ts";

// The playful one-liner on a share card. It is picked from the card itself (which squares are
// filled), so the same card always gets the same line and stays cacheable.

/** Longest verdict that fits on one line of the share card. */
export const VERDICT_MAX = 52;

type Few = (missing: string[]) => string;

interface Lines {
  /** Exactly one square missing. */
  one: ((m: string) => string)[];
  /** Two to four missing, used when the names fit. */
  few: Few[];
  /** Under a quarter filled. */
  low: string[];
  /** A quarter to three quarters. */
  mid: string[];
  /** Three quarters or more, with too many missing to name. */
  high: string[];
}

const list = (m: string[]) => `${m.slice(0, -1).join(", ")} and ${m.at(-1)}`;

const LINES: Record<BoardId, Lines> = {
  reps: {
    one: [(m) => `One set of ${m} away from glory.`, (m) => `${m} reps. Just ${m}. How hard can it be?`],
    few: [(m) => `${list(m)} reps: suspiciously avoided.`, (m) => `Never heard of ${list(m)}.`],
    low: ["Creature of habit. Same reps, every set.", "Found a rep count. Married it."],
    mid: ["Halfway there. The odd numbers are judging.", "Rep ranges? Never met them."],
    high: ["So close the numbers can smell it.", "Counting like a pro. Almost."],
  },
  az: {
    one: [(m) => `${m} is ghosting you.`, (m) => `Fluent in gym, except ${m}.`],
    few: [(m) => `${list(m)}: the letters that got away.`, (m) => `Still looking for ${list(m)}.`],
    low: ["The gym vocabulary of a toddler.", "Knows three exercises. Loves them."],
    mid: ["Half an alphabet. Curls carry the team.", "Spelling is hard. So is leg day."],
    high: ["Fluent in gym. Mostly.", "A few letters short of a dictionary."],
  },
  muscles: {
    one: [(m) => `${m} filed a missing person report.`, (m) => `Everything works except ${m}.`],
    few: [(m) => `${list(m)} send their regards.`, (m) => `${list(m)}: still waiting.`],
    low: ["Trains a few muscles very seriously.", "A specialist. In very few muscles."],
    mid: ["Half a body. The other half is on holiday.", "Some muscles were not invited."],
    high: ["Nearly the whole body. Nearly.", "Built different. Not finished, though."],
  },
  clock: {
    one: [(m) => `${m} is the only hour you fear.`, (m) => `Every hour but ${m}. Respect.`],
    few: [(m) => `${list(m)}: hours that don't exist.`, (m) => `Never seen at ${list(m)}.`],
    low: ["Creature of the same hour.", "The gym knows exactly when you'll show up."],
    mid: ["Half the clock. The other half sleeps.", "Not a morning person. Or an evening one."],
    high: ["You don't have a gym hour. You have a gym day.", "Is anyone checking if you sleep?"],
  },
};

const FULL = ["FULL CARD. BINGO.", "FULL CARD. Frame it.", "FULL CARD. Nothing left to prove."];
const EMPTY = ["Blank card. The gym misses you.", "Nothing yet. The squares are patient."];

/** Small stable hash, so the pick varies between cards but not between renders. */
function hash(text: string): number {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** The verdict for a board, given its state as a string of 0s and 1s. */
export function verdict(board: BoardId, state: string): string {
  const labels = BOARD_META[board].labels;
  const missing = labels.filter((_, i) => state[i] !== "1");
  const filled = labels.length - missing.length;
  const lines = LINES[board];
  const pick = <T,>(options: T[]) => options[hash(board + state) % options.length];
  const fits = (text: string) => (text.length <= VERDICT_MAX ? text : null);

  if (missing.length === 0) return pick(FULL);
  if (filled === 0) return pick(EMPTY);
  if (missing.length === 1) {
    const line = fits(pick(lines.one)(missing[0]));
    if (line) return line;
  }
  if (missing.length <= 4) {
    const line = fits(pick(lines.few)(missing));
    if (line) return line;
  }
  const ratio = filled / labels.length;
  return pick(ratio < 0.25 ? lines.low : ratio < 0.75 ? lines.mid : lines.high);
}

/** Every fixed line, for tests. */
export const ALL_FIXED_LINES = [
  ...FULL,
  ...EMPTY,
  ...Object.values(LINES).flatMap((l) => [...l.low, ...l.mid, ...l.high]),
];
