import { ghostStatus } from "./ghost.ts";
import type {
  SetSummary,
  TemplateLite,
  WeightUnit,
  WorkoutSummary,
} from "./types.ts";

// ---------------------------------------------------------------------------
// Board model
// ---------------------------------------------------------------------------

export type BoardId = "reps" | "az" | "muscles" | "clock";

export interface Square {
  key: string;
  label: string;
  done: boolean;
  count: number;
  /** Shown when a filled square is tapped: the set or workout that earned it. */
  detail?: string;
  /** Shown when an empty square is tapped: how to fill it. */
  hint?: string;
  /** A short joke for empty squares. */
  quip?: string;
  /** Small text under the label on the tile (e.g. the exercise that filled it). */
  sub?: string;
}

export interface Board {
  id: BoardId;
  title: string;
  emoji: string;
  subtitle: string;
  cols: number;
  squares: Square[];
  filled: number;
  total: number;
  /** Completed bingo lines (rows/columns), where the board has them. */
  lines: number;
  /** Index sets of the board's lines, used to highlight completed ones. */
  lineDefs: number[][];
  /** One-line call to action for the easiest empty square. */
  nextUp?: string;
  /** Extra stats line under the board. */
  extra?: string;
}

export type RangeKind = "week" | "month" | "2months" | "year";

export const RANGES: { id: RangeKind; label: string }[] = [
  { id: "year", label: "Year" },
  { id: "2months", label: "2 months" },
  { id: "month", label: "Month" },
  { id: "week", label: "Week" },
];

export interface BoardOptions {
  unit: WeightUnit;
  /** Which kind of period the boards cover. Default: year. */
  range?: RangeKind;
  /** 0 = the current period, 1 = the one before, ... */
  offset?: number;
  now?: Date;
}

// ---------------------------------------------------------------------------
// Static board definitions (also used by the share card)
// ---------------------------------------------------------------------------

export const REP_LABELS = Array.from({ length: 20 }, (_, i) => String(i + 1));
export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
// In themed rows of three (the board's columns), each one a BINGO line: see MUSCLE_ROWS.
export const MUSCLES: { key: string; label: string }[] = [
  { key: "chest", label: "Chest" },
  { key: "shoulders", label: "Shoulders" },
  { key: "triceps", label: "Triceps" },
  { key: "lats", label: "Lats" },
  { key: "upper_back", label: "Upper back" },
  { key: "biceps", label: "Biceps" },
  { key: "quadriceps", label: "Quads" },
  { key: "hamstrings", label: "Hamstrings" },
  { key: "glutes", label: "Glutes" },
  { key: "calves", label: "Calves" },
  { key: "abductors", label: "Abductors" },
  { key: "adductors", label: "Adductors" },
  { key: "traps", label: "Traps" },
  { key: "forearms", label: "Forearms" },
  { key: "neck", label: "Neck" },
  { key: "abdominals", label: "Abs" },
  { key: "lower_back", label: "Lower back" },
];
/** Names of the Muscle Map rows, in order. */
export const MUSCLE_ROWS = ["Push", "Pull", "Legs", "Leg day extras", "The forgotten ones", "Core"];
export const HOUR_LABELS = Array.from({ length: 24 }, (_, h) => hourLabel(h));

export const BOARD_META: Record<
  BoardId,
  { title: string; emoji: string; cols: number; labels: string[] }
> = {
  reps: { title: "Rep Bingo", emoji: "🔢", cols: 5, labels: REP_LABELS },
  az: { title: "Gym Alphabet", emoji: "🔤", cols: 4, labels: LETTERS },
  muscles: {
    title: "Muscle Map",
    emoji: "💪",
    cols: 3,
    labels: MUSCLES.map((m) => m.label),
  },
  clock: { title: "Gym Clock", emoji: "⏰", cols: 6, labels: HOUR_LABELS },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const KG_PER_LB = 0.45359237;

export function formatWeight(kg: number, unit: WeightUnit): string {
  const v = unit === "lbs" ? kg / KG_PER_LB : kg;
  const rounded = Math.round(v * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} ${unit === "lbs" ? "lb" : "kg"}`;
}

/** Round a suggested load to something you can actually load. */
export function roundLoad(kg: number, unit: WeightUnit): number {
  if (unit === "lbs") {
    const lb = kg / KG_PER_LB;
    const step = lb >= 45 ? 5 : 2.5;
    return (Math.max(step, Math.round(lb / step) * step)) * KG_PER_LB;
  }
  const step = kg >= 20 ? 2.5 : 1;
  return Math.max(step, Math.round(kg / step) * step);
}

/** Epley-based conversion of a load from one rep count to another. */
export function convertLoad(weightKg: number, fromReps: number, toReps: number): number {
  return (weightKg * (1 + fromReps / 30)) / (1 + toReps / 30);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function hourLabel(h: number): string {
  if (h === 0) return "12am";
  if (h === 12) return "12pm";
  return h < 12 ? `${h}am` : `${h - 12}pm`;
}

export function firstLetter(title: string): string | null {
  const plain = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const m = plain.match(/[A-Z]/);
  return m ? m[0] : null;
}

function countsAsWork(s: SetSummary): boolean {
  return s.type !== "warmup";
}

function byNewest(workouts: WorkoutSummary[]): WorkoutSummary[] {
  return [...workouts].sort((a, b) => (a.start < b.start ? 1 : a.start > b.start ? -1 : 0));
}

function rowLines(total: number, cols: number): number[][] {
  const lines: number[][] = [];
  for (let start = 0; start + cols <= total; start += cols) {
    lines.push(Array.from({ length: cols }, (_, i) => start + i));
  }
  return lines;
}

function colLines(total: number, cols: number): number[][] {
  const rows = Math.floor(total / cols);
  return Array.from({ length: cols }, (_, c) => Array.from({ length: rows }, (_, r) => r * cols + c));
}

function countLines(squares: Square[], lineDefs: number[][]): number {
  return lineDefs.filter((line) => line.every((i) => squares[i]?.done)).length;
}

function finish(
  board: Omit<Board, "filled" | "total" | "lines">,
): Board {
  const filled = board.squares.filter((s) => s.done).length;
  return {
    ...board,
    filled,
    total: board.squares.length,
    lines: countLines(board.squares, board.lineDefs),
  };
}


// ---------------------------------------------------------------------------
// Periods: week (Mon–Sun), month, two-month block (Jan–Feb, Mar–Apr, ...), year
// ---------------------------------------------------------------------------

export interface Period {
  kind: RangeKind;
  offset: number;
  start: Date;
  end: Date;
  /** Heading, e.g. "This week", "October 2026". */
  label: string;
  /** For use inside a sentence, e.g. "this week", "in October 2026". */
  phrase: string;
  /** Date span, e.g. "Dec 14 – Dec 20". */
  dates: string;
}

export function startOfWeek(d: Date): Date {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  const day = (s.getDay() + 6) % 7; // Monday = 0
  s.setDate(s.getDate() - day);
  return s;
}

export function startOfPeriod(kind: RangeKind, d: Date): Date {
  if (kind === "week") return startOfWeek(d);
  if (kind === "month") return new Date(d.getFullYear(), d.getMonth(), 1);
  if (kind === "2months") return new Date(d.getFullYear(), d.getMonth() - (d.getMonth() % 2), 1);
  return new Date(d.getFullYear(), 0, 1);
}

function shiftPeriod(kind: RangeKind, start: Date, n: number): Date {
  const s = new Date(start);
  if (kind === "week") s.setDate(s.getDate() + 7 * n);
  else if (kind === "month") s.setMonth(s.getMonth() + n);
  else if (kind === "2months") s.setMonth(s.getMonth() + 2 * n);
  else s.setFullYear(s.getFullYear() + n);
  return s;
}

const MONTH = (d: Date) => d.toLocaleDateString("en-US", { month: "short" });
const MONTH_LONG = (d: Date) => d.toLocaleDateString("en-US", { month: "long" });

/** Absolute name of the period starting at `start`, e.g. "week of Dec 8", "Sep–Oct 2026". */
export function periodName(kind: RangeKind, start: Date): string {
  if (kind === "week") return `week of ${formatDate(start.toISOString())}`;
  if (kind === "month") return `${MONTH_LONG(start)} ${start.getFullYear()}`;
  if (kind === "2months") {
    const second = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    return `${MONTH(start)}–${MONTH(second)} ${start.getFullYear()}`;
  }
  return String(start.getFullYear());
}

const RELATIVE: Record<RangeKind, [string, string]> = {
  week: ["this week", "last week"],
  month: ["this month", "last month"],
  "2months": ["these two months", "the two months before"],
  year: ["this year", "last year"],
};

export function periodFor(opts: Pick<BoardOptions, "range" | "offset" | "now">): Period {
  const kind = opts.range ?? "year";
  const offset = Math.max(0, opts.offset ?? 0);
  const now = opts.now ?? new Date();
  const start = shiftPeriod(kind, startOfPeriod(kind, now), -offset);
  const end = shiftPeriod(kind, start, 1);
  const name = periodName(kind, start);
  const phrase = offset < 2 ? RELATIVE[kind][offset] : kind === "week" ? `the ${name}` : `in ${name}`;
  const label = offset < 2 ? phrase[0].toUpperCase() + phrase.slice(1) : name[0].toUpperCase() + name.slice(1);
  const last = new Date(end.getTime() - 1);
  const dates =
    kind === "year"
      ? `Jan 1 – Dec 31, ${start.getFullYear()}`
      : `${formatDate(start.toISOString())} – ${formatDate(last.toISOString())}`;
  return { kind, offset, start, end, label, phrase, dates };
}

/** How many periods back the oldest workout goes (0 if all are in the current one). */
export function oldestOffset(kind: RangeKind, workouts: WorkoutSummary[], now: Date = new Date()): number {
  if (!workouts.length) return 0;
  const oldest = workouts.reduce((a, w) => (w.start < a ? w.start : a), workouts[0].start);
  const target = startOfPeriod(kind, new Date(oldest)).getTime();
  let s = startOfPeriod(kind, now);
  let n = 0;
  while (s.getTime() > target && n < 2000) {
    s = shiftPeriod(kind, s, -1);
    n++;
  }
  return n;
}

function within(workouts: WorkoutSummary[], p: Period): WorkoutSummary[] {
  const a = p.start.getTime();
  const b = p.end.getTime();
  return workouts.filter((w) => {
    const t = new Date(w.start).getTime();
    return t >= a && t < b;
  });
}

/** "Lat Pulldown (Cable)" -> "Lat Pulldown", for small tiles. */
export function shortTitle(title: string): string {
  return title.replace(/\s*\([^)]*\)\s*$/, "");
}

// ---------------------------------------------------------------------------
// Rep Bingo: a working set of every rep count from 1 to 20
// ---------------------------------------------------------------------------

const REP_QUIPS: Record<number, string> = {
  1: "A single. The purest rep.",
  7: "Seven. Lucky, apparently not for you.",
  11: "One past ten. Brave.",
  13: "Nobody does 13. That's why it's worth more.",
  14: "Fourteen: too many to brag about, too few to suffer.",
  16: "Sixteen. Sweet, but not on your log.",
  17: "The forgotten rep count.",
  18: "Eighteen. Legally an adult set.",
  19: "So close to 20 that nobody stops here.",
};

export function repBoard(workouts: WorkoutSummary[], opts: BoardOptions): Board {
  const period = periodFor(opts);
  const squares: Square[] = REP_LABELS.map((label) => ({ key: label, label, done: false, count: 0 }));

  for (const w of byNewest(within(workouts, period))) {
    for (const ex of w.exercises) {
      for (const s of ex.sets) {
        if (!countsAsWork(s) || s.reps == null) continue;
        const reps = Math.round(s.reps);
        if (reps < 1 || reps > 20) continue;
        const sq = squares[reps - 1];
        sq.count++;
        if (!sq.done) {
          sq.done = true;
          const load = s.weightKg ? `${formatWeight(s.weightKg, opts.unit)} × ${reps}` : `× ${reps}`;
          sq.detail = `${ex.title} ${load} · ${formatDate(w.start)}`;
          sq.sub = shortTitle(ex.title);
        }
      }
    }
  }

  // Hints come from your whole history, newest first.
  type Candidate = { title: string; reps: number; weightKg: number | null; start: string };
  const recent: Candidate[] = [];
  outer: for (const w of byNewest(workouts)) {
    for (const ex of w.exercises) {
      for (const s of ex.sets) {
        if (!countsAsWork(s) || s.reps == null) continue;
        const reps = Math.round(s.reps);
        if (reps < 1 || reps > 20) continue;
        recent.push({ title: ex.title, reps, weightKg: s.weightKg, start: w.start });
        if (recent.length >= 600) break outer;
      }
    }
  }

  let nextUp: string | undefined;
  let bestDistance = Infinity;
  for (const sq of squares) {
    if (sq.done) continue;
    const n = Number(sq.label);
    sq.quip = REP_QUIPS[n] ?? "Rare air. Go get it.";
    sq.sub = ghostStatus("reps", sq.label);
    let best: Candidate | undefined;
    for (const c of recent) {
      const d = Math.abs(c.reps - n);
      if (d > 4) continue;
      if (!best || d < Math.abs(best.reps - n)) best = c;
    }
    if (best) {
      const d = Math.abs(best.reps - n);
      const w = best.weightKg && best.weightKg > 0
        ? ` ${formatWeight(roundLoad(convertLoad(best.weightKg, best.reps, n), opts.unit), opts.unit)}`
        : "";
      sq.hint = d === 0
        ? `You've done it before: ${best.title}${w} × ${n} on ${formatDate(best.start)}. Do it again.`
        : `Try ${best.title}${w} × ${n}. You did ${best.reps} reps on ${formatDate(best.start)}.`;
      if (d < bestDistance) {
        bestDistance = d;
        nextUp = `Easiest next: ${n} reps. Try ${best.title}${w} × ${n}.`;
      }
    } else {
      sq.hint = `Pick any exercise and stop at exactly ${n}. Not ${n - 1}. Not ${n + 1}.`;
    }
  }
  if (!nextUp) {
    const firstMissing = squares.find((s) => !s.done);
    nextUp = firstMissing
      ? `Easiest next: a set of exactly ${firstMissing.label}.`
      : `Every rep count from 1 to 20 ${period.phrase}. Unhinged. Respect.`;
  }

  const cols = 5;
  const lineDefs = lineDefsFor("reps");
  return finish({
    id: "reps",
    title: "Rep Bingo",
    emoji: "🔢",
    subtitle: `A working set of every rep count from 1 to 20, ${period.phrase}. Warm-ups don't count.`,
    cols,
    squares,
    lineDefs,
    nextUp,
  });
}

// ---------------------------------------------------------------------------
// Gym Alphabet: an exercise for every letter
// ---------------------------------------------------------------------------

function exerciseCounts(workouts: WorkoutSummary[]): Map<string, Map<string, { count: number; last: string }>> {
  const perLetter = new Map<string, Map<string, { count: number; last: string }>>();
  for (const w of workouts) {
    const seen = new Set<string>();
    for (const ex of w.exercises) {
      if (!ex.sets.some(countsAsWork) || seen.has(ex.title)) continue;
      seen.add(ex.title);
      const letter = firstLetter(ex.title);
      if (!letter) continue;
      const m = perLetter.get(letter) ?? new Map();
      const cur = m.get(ex.title) ?? { count: 0, last: w.start };
      cur.count++;
      if (w.start > cur.last) cur.last = w.start;
      m.set(ex.title, cur);
      perLetter.set(letter, m);
    }
  }
  return perLetter;
}

export function alphabetBoard(
  workouts: WorkoutSummary[],
  templates: TemplateLite[],
  opts: Pick<BoardOptions, "range" | "offset" | "now"> = {},
): Board {
  const period = periodFor(opts);
  const inPeriod = exerciseCounts(within(workouts, period));
  const ever = exerciseCounts(workouts);
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const equipmentUse = new Map<string, number>();
  for (const w of workouts) {
    for (const ex of w.exercises) {
      const eq = templateById.get(ex.templateId)?.equipment;
      if (eq) equipmentUse.set(eq, (equipmentUse.get(eq) ?? 0) + 1);
    }
  }
  const favEquipment = [...equipmentUse.entries()].sort((a, b) => b[1] - a[1]).map(([e]) => e);
  const everTitles = new Set([...ever.values()].flatMap((m) => [...m.keys()]));
  const useLibrary = libraryMatchesLog(workouts, templates);

  const squares: Square[] = LETTERS.map((letter) => {
    const m = inPeriod.get(letter);
    if (m && m.size) {
      const sorted = [...m.entries()].sort((a, b) => b[1].count - a[1].count);
      const [title, info] = sorted[0];
      const more = sorted.length > 1 ? ` · +${sorted.length - 1} more` : "";
      const total = sorted.reduce((sum, [, v]) => sum + v.count, 0);
      return {
        key: letter,
        label: letter,
        done: true,
        count: total,
        detail: `${title} · ${info.count}× · last ${formatDate(info.last)}${more}`,
        sub: shortTitle(title),
      };
    }
    const mine = [...(ever.get(letter)?.entries() ?? [])].sort((a, b) => b[1].count - a[1].count).map(([t]) => t);
    const lib = (useLibrary ? templates : [])
      .filter((t) => !t.custom && firstLetter(t.title) === letter && !everTitles.has(t.title))
      .sort((a, b) => rank(favEquipment, a.equipment) - rank(favEquipment, b.equipment))
      .map((t) => t.title);
    const options = (mine.length ? mine : lib).slice(0, 3);
    return {
      key: letter,
      label: letter,
      done: false,
      count: 0,
      sub: ghostStatus("az", letter),
      hint: mine.length
        ? `Your ${letter}: ${options.join(", ")}.`
        : options.length
          ? `Try ${options.join(", ")}.`
          : useLibrary
            ? `No exercise in your library starts with ${letter}. A custom one counts. We won't judge. (We will.)`
            : `Nothing you've logged starts with ${letter}. Search Hevy's exercise list for one, or make a custom one.`,
      quip: mine.length
        ? `You know ${shortTitle(mine[0])}. It misses you.`
        : options.length
          ? `You've been ghosting ${letter}.`
          : useLibrary
            ? `${letter} is the final boss.`
            : `You've been ghosting ${letter}.`,
    };
  });

  const missing = squares.filter((s) => !s.done);
  const nextUp = missing.length
    ? `Still ghosting ${missing.length > 8 ? `${missing.length} letters` : missing.map((s) => s.label).join(", ")}. ${missing[0].label}: ${missing[0].hint}`
    : `Full alphabet ${period.phrase}. You are the dictionary.`;

  return finish({
    id: "az",
    title: "Gym Alphabet",
    emoji: "🔤",
    subtitle: `An exercise for every letter, ${period.phrase}. Every row of letters is a line.`,
    cols: 4,
    squares,
    lineDefs: lineDefsFor("az"),
    nextUp,
  });
}

function rank(order: string[], value: string): number {
  const i = order.indexOf(value);
  return i === -1 ? order.length : i;
}

/**
 * The API returns the exercise library in English, but logged workouts carry the names from the
 * user's Hevy language. When those differ, library titles make misleading hints (an English name
 * can start with a different letter), so only suggest exercises from the user's own history.
 */
export function libraryMatchesLog(workouts: WorkoutSummary[], templates: TemplateLite[]): boolean {
  const byId = new Map(templates.map((t) => [t.id, t]));
  let same = 0;
  let different = 0;
  for (const w of workouts.slice(0, 200)) {
    for (const ex of w.exercises) {
      const t = byId.get(ex.templateId);
      if (!t || t.custom) continue;
      if (t.title === ex.title) same++;
      else different++;
    }
  }
  return same >= different;
}

// ---------------------------------------------------------------------------
// Muscle Map: every muscle group in one period
// ---------------------------------------------------------------------------

const PERIOD_NOUN: Record<RangeKind, string> = {
  week: "week",
  month: "month",
  "2months": "two months",
  year: "year",
};

export function muscleBoard(
  workouts: WorkoutSummary[],
  templates: TemplateLite[],
  opts: BoardOptions,
): Board {
  const period = periodFor(opts);
  const kind = period.kind;
  const a = period.start.getTime();
  const b = period.end.getTime();

  const templateById = new Map(templates.map((t) => [t.id, t]));
  const useLibrary = libraryMatchesLog(workouts, templates);
  const valid = new Set(MUSCLES.map((m) => m.key));
  const sets = new Map<string, { n: number; example: string }>();
  const byPeriod = new Map<number, Set<string>>();
  const history = new Map<string, Map<string, number>>(); // muscle -> exercise title -> times

  for (const w of byNewest(workouts)) {
    const start = new Date(w.start);
    const bucket = startOfPeriod(kind, start).getTime();
    const inPeriod = start.getTime() >= a && start.getTime() < b;
    for (const ex of w.exercises) {
      const t = templateById.get(ex.templateId);
      if (!t || !valid.has(t.primary)) continue;
      const work = ex.sets.filter(countsAsWork).length;
      if (!work) continue;
      const bs = byPeriod.get(bucket) ?? new Set<string>();
      bs.add(t.primary);
      byPeriod.set(bucket, bs);
      const h = history.get(t.primary) ?? new Map<string, number>();
      h.set(ex.title, (h.get(ex.title) ?? 0) + 1);
      history.set(t.primary, h);
      if (inPeriod) {
        const cur = sets.get(t.primary) ?? { n: 0, example: `${ex.title} · ${formatDate(w.start)}` };
        cur.n += work;
        sets.set(t.primary, cur);
      }
    }
  }

  const squares: Square[] = MUSCLES.map(({ key, label }) => {
    const hit = sets.get(key);
    if (hit) {
      return {
        key,
        label,
        done: true,
        count: hit.n,
        detail: `${hit.n} sets · latest: ${hit.example}`,
        sub: `${hit.n} set${hit.n === 1 ? "" : "s"}`,
      };
    }
    const mine = [...(history.get(key)?.entries() ?? [])].sort((x, y) => y[1] - x[1]).map(([t]) => t);
    const lib = useLibrary ? templates.filter((t) => t.primary === key && !t.custom).map((t) => t.title) : [];
    const ideas = (mine.length ? mine : lib).slice(0, 2);
    return {
      key,
      label,
      done: false,
      count: 0,
      sub: ghostStatus("muscles", label),
      hint: ideas.length
        ? `${mine.length ? "Your usual" : "Try"}: ${ideas.join(" or ")}.`
        : `Any exercise that hits it counts. Hevy's exercise list can filter by ${label.toLowerCase()}.`,
      quip: MUSCLE_QUIPS[key] ?? `Your ${label.toLowerCase()} miss you.`,
    };
  });

  let bestCount = 0;
  let bestStart = 0;
  let fullPeriods = 0;
  for (const [start, s] of byPeriod) {
    if (s.size > bestCount) {
      bestCount = s.size;
      bestStart = start;
    }
    if (s.size === MUSCLES.length) fullPeriods++;
  }
  const missing = squares.filter((s) => !s.done);
  const nextUp = missing.length
    ? `${missing.length} to go ${period.phrase}. ${missing[0].label}: ${missing[0].hint}`
    : `FULL BODY BINGO ${period.phrase}. Every muscle, one ${PERIOD_NOUN[kind]}.`;
  const noun = PERIOD_NOUN[kind];

  return finish({
    id: "muscles",
    title: "Muscle Map",
    emoji: "💪",
    subtitle: `Every muscle group, ${period.phrase}. The main muscle of each exercise counts. Rows: push, pull, legs, leg day extras, the forgotten ones, core.`,
    cols: 3,
    squares,
    lineDefs: lineDefsFor("muscles"),
    nextUp,
    extra: bestCount
      ? `Best ${noun} ever: ${bestCount}/${MUSCLES.length} (${periodName(kind, new Date(bestStart))}) · Full-body ${noun === "two months" ? "two-month blocks" : `${noun}s`}: ${fullPeriods}`
      : undefined,
  });
}

const MUSCLE_QUIPS: Record<string, string> = {
  neck: "Nobody trains neck. Be nobody.",
  adductors: "The inner thigh machine is free. It's always free.",
  abductors: "The outer thigh machine. Make eye contact with no one.",
  calves: "Calves: genetics, or just skipped?",
  forearms: "Grip is a muscle. Allegedly.",
  lower_back: "Your lower back filed a missing-person report.",
  hamstrings: "Quads have been doing all the work.",
  abdominals: "Abs are made in the kitchen. And here. Mostly here.",
  traps: "Shrugs. The easiest square on the board.",
};

// ---------------------------------------------------------------------------
// Gym Clock: a workout started in every hour of the day
// ---------------------------------------------------------------------------

function hourQuip(h: number): string {
  if (h <= 3) return "Vampire hours. Is your gym even open?";
  if (h === 4) return "4am: the gym belongs to you and the cleaners.";
  if (h === 5) return "The 5am club is recruiting.";
  if (h <= 8) return "Early bird gets the squat rack.";
  if (h >= 11 && h <= 13) return "The lunch-break lifter.";
  if (h >= 17 && h <= 19) return "Peak hour. Good luck getting a bench.";
  if (h >= 21) return "Night owl session. Empty gym, loud music.";
  return "An off-peak hour. Machines all yours.";
}

export function clockBoard(workouts: WorkoutSummary[], opts: Pick<BoardOptions, "range" | "offset" | "now"> = {}): Board {
  const period = periodFor(opts);
  const squares: Square[] = HOUR_LABELS.map((label, h) => ({
    key: String(h),
    label,
    done: false,
    count: 0,
  }));
  for (const w of byNewest(within(workouts, period))) {
    const h = new Date(w.start).getHours();
    const sq = squares[h];
    sq.count++;
    if (!sq.done) {
      sq.done = true;
      sq.detail = `${w.title} · ${formatDate(w.start)}`;
    }
  }
  // Usual hour comes from your whole history.
  const usual = new Array<number>(24).fill(0);
  for (const w of workouts) usual[new Date(w.start).getHours()]++;
  for (const [h, sq] of squares.entries()) {
    if (sq.done) {
      sq.detail = `${sq.count} workout${sq.count === 1 ? "" : "s"} · latest: ${sq.detail}`;
      sq.sub = `${sq.count}×`;
    } else {
      sq.quip = hourQuip(h);
      sq.sub = ghostStatus("clock", sq.label);
      sq.hint = `Start a workout between ${hourLabel(h)} and ${hourLabel((h + 1) % 24)}.`;
    }
  }
  let nextUp: string | undefined;
  const bh = usual.indexOf(Math.max(...usual));
  if (!squares[bh].done) {
    nextUp = `Your usual time is ${hourLabel(bh)}, and it's still empty ${period.phrase}. Easy square.`;
  }
  for (let d = 1; d < 24 && !nextUp; d++) {
    for (const h of [bh - d, bh + d]) {
      const idx = (h + 24) % 24;
      if (!squares[idx].done) {
        nextUp = `Your usual time is ${hourLabel(bh)}. Easiest next: ${squares[idx].label}.`;
        break;
      }
    }
  }
  const cols = 6;
  return finish({
    id: "clock",
    title: "Gym Clock",
    emoji: "⏰",
    subtitle: `A workout started in every hour of the day, ${period.phrase}. Rows: night, morning, afternoon, evening.`,
    cols,
    squares,
    lineDefs: lineDefsFor("clock"),
    nextUp: nextUp ?? "Every hour of the day. Do you live there?",
  });
}

// ---------------------------------------------------------------------------

export function allBoards(
  workouts: WorkoutSummary[],
  templates: TemplateLite[],
  opts: BoardOptions,
): Record<BoardId, Board> {
  return {
    reps: repBoard(workouts, opts),
    az: alphabetBoard(workouts, templates, opts),
    muscles: muscleBoard(workouts, templates, opts),
    clock: clockBoard(workouts, opts),
  };
}

/** Compact, non-personal encoding of which squares are filled (for share cards). */
export function encodeBoard(board: Board): string {
  return board.squares.map((s) => (s.done ? "1" : "0")).join("");
}

export function isBoardId(v: string | null): v is BoardId {
  return v === "reps" || v === "az" || v === "muscles" || v === "clock";
}

/** Rows of `cols`, the last one shorter when the labels don't fill it. */
function allRows(total: number, cols: number): number[][] {
  return Array.from({ length: Math.ceil(total / cols) }, (_, r) =>
    Array.from({ length: Math.min(cols, total - r * cols) }, (_, i) => r * cols + i),
  );
}

/**
 * A board's BINGO lines: rows and columns on Rep Bingo; rows on the others (Gym Clock: night,
 * morning, afternoon, evening; Muscle Map: themed rows; Gym Alphabet: four letters at a time).
 */
export function lineDefsFor(id: BoardId): number[][] {
  const { cols, labels } = BOARD_META[id];
  if (id === "reps") return [...rowLines(labels.length, cols), ...colLines(labels.length, cols)];
  if (id === "clock") return rowLines(labels.length, cols);
  return allRows(labels.length, cols);
}

/** What each line is called, e.g. "Legs", "A–D", "Morning", "Row 1". */
export function lineNamesFor(id: BoardId): string[] {
  const { cols, labels } = BOARD_META[id];
  if (id === "muscles") return MUSCLE_ROWS;
  if (id === "clock") return ["Night", "Morning", "Afternoon", "Evening"];
  if (id === "az") return allRows(labels.length, cols).map((r) => `${labels[r[0]]}–${labels[r[r.length - 1]]}`);
  const rows = Math.floor(labels.length / cols);
  return [
    ...Array.from({ length: rows }, (_, r) => `${labels[r * cols]}–${labels[r * cols + cols - 1]}`),
    ...Array.from({ length: cols }, (_, c) => `Column ${c + 1}`),
  ];
}

/** Lines as they're called: boards without lines have one, the full card. */
export function cardLinesFor(id: BoardId): number[][] {
  const defs = lineDefsFor(id);
  return defs.length ? defs : [BOARD_META[id].labels.map((_, i) => i)];
}

export function effectiveLines(board: Board): number[][] {
  return board.lineDefs.length ? board.lineDefs : [board.squares.map((_, i) => i)];
}

/** Indexes (into effectiveLines) of lines whose squares are all stamped. */
export function completeLines(board: Board): number[] {
  return effectiveLines(board).flatMap((line, i) => (line.every((j) => board.squares[j]?.done) ? [i] : []));
}
