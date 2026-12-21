import type { BingoData, ExerciseSummary, TemplateLite, WorkoutSummary } from "./types.ts";

// A made-up lifter with ~2 years of history, used for the demo and for development.
// Deterministic: the same date always produces the same data.

/**
 * The demo's "today": a fixed Friday evening late in the year, so "This year" is always full of
 * BINGO lines, whenever someone visits (even in January). Built in the visitor's time zone.
 */
export function demoNow(): Date {
  return new Date(2026, 11, 18, 20, 30);
}

type T = [id: string, title: string, primary: string, secondary: string[], equipment: string];

const LIB: T[] = [
  ["d01", "Arnold Press (Dumbbell)", "shoulders", ["triceps"], "dumbbell"],
  ["d02", "Ab Wheel", "abdominals", [], "other"],
  ["d03", "Bench Press (Barbell)", "chest", ["triceps", "shoulders"], "barbell"],
  ["d04", "Bicep Curl (Dumbbell)", "biceps", ["forearms"], "dumbbell"],
  ["d05", "Bulgarian Split Squat", "quadriceps", ["glutes", "hamstrings"], "dumbbell"],
  ["d06", "Cable Fly Crossovers", "chest", ["shoulders"], "machine"],
  ["d07", "Chin Up", "lats", ["biceps"], "none"],
  ["d08", "Crunch", "abdominals", [], "none"],
  ["d09", "Deadlift (Barbell)", "hamstrings", ["glutes", "lower_back"], "barbell"],
  ["d10", "Dumbbell Row", "upper_back", ["biceps", "lats"], "dumbbell"],
  ["d11", "EZ Bar Biceps Curl", "biceps", ["forearms"], "barbell"],
  ["d12", "Face Pull", "shoulders", ["upper_back"], "machine"],
  ["d13", "Front Squat", "quadriceps", ["glutes"], "barbell"],
  ["d14", "Farmers Walk", "forearms", ["traps"], "dumbbell"],
  ["d15", "Goblet Squat", "quadriceps", ["glutes"], "kettlebell"],
  ["d16", "Hip Thrust (Barbell)", "glutes", ["hamstrings"], "barbell"],
  ["d17", "Hammer Curl (Dumbbell)", "biceps", ["forearms"], "dumbbell"],
  ["d18", "Hanging Leg Raise", "abdominals", [], "none"],
  ["d19", "Incline Bench Press (Dumbbell)", "chest", ["shoulders", "triceps"], "dumbbell"],
  ["d20", "Jump Squat", "quadriceps", ["glutes", "calves"], "none"],
  ["d21", "Kettlebell Swing", "glutes", ["hamstrings", "lower_back"], "kettlebell"],
  ["d22", "Lat Pulldown (Cable)", "lats", ["biceps"], "machine"],
  ["d23", "Lateral Raise (Dumbbell)", "shoulders", [], "dumbbell"],
  ["d24", "Leg Press (Machine)", "quadriceps", ["glutes"], "machine"],
  ["d25", "Leg Extension (Machine)", "quadriceps", [], "machine"],
  ["d26", "Lying Leg Curl (Machine)", "hamstrings", [], "machine"],
  ["d27", "Muscle Up", "lats", ["triceps"], "none"],
  ["d28", "Nordic Hamstring Curl", "hamstrings", [], "none"],
  ["d29", "Overhead Press (Barbell)", "shoulders", ["triceps"], "barbell"],
  ["d30", "Pull Up", "lats", ["biceps"], "none"],
  ["d31", "Push Up", "chest", ["triceps"], "none"],
  ["d32", "Preacher Curl (Barbell)", "biceps", [], "barbell"],
  ["d33", "Romanian Deadlift (Barbell)", "hamstrings", ["glutes", "lower_back"], "barbell"],
  ["d34", "Squat (Barbell)", "quadriceps", ["glutes", "hamstrings"], "barbell"],
  ["d35", "Seated Cable Row - V Grip (Cable)", "upper_back", ["biceps", "lats"], "machine"],
  ["d36", "Shrug (Dumbbell)", "traps", [], "dumbbell"],
  ["d37", "Standing Calf Raise (Machine)", "calves", [], "machine"],
  ["d38", "Skullcrusher (Barbell)", "triceps", [], "barbell"],
  ["d39", "Triceps Pushdown", "triceps", [], "machine"],
  ["d40", "T Bar Row", "upper_back", ["lats", "biceps"], "barbell"],
  ["d41", "Upright Row (Cable)", "shoulders", ["traps"], "machine"],
  ["d42", "V Up", "abdominals", [], "none"],
  ["d43", "Walking Lunge (Dumbbell)", "quadriceps", ["glutes"], "dumbbell"],
  ["d44", "Wrist Curl (Barbell)", "forearms", [], "barbell"],
  ["d45", "Zercher Squat", "quadriceps", ["glutes"], "barbell"],
  // In the library but never (or rarely) logged: these feed the hints.
  ["d46", "Hip Adduction (Machine)", "adductors", [], "machine"],
  ["d47", "Hip Abduction (Machine)", "abductors", [], "machine"],
  ["d48", "Lying Neck Extension", "neck", [], "plate"],
  ["d49", "Back Extension (Hyperextension)", "lower_back", ["glutes"], "none"],
  ["d50", "Good Morning (Barbell)", "hamstrings", ["lower_back"], "barbell"],
  ["d51", "Reverse Wrist Curl", "forearms", [], "barbell"],
  ["d52", "Incline Bench Press (Barbell)", "chest", ["shoulders"], "barbell"],
  ["d53", "Iso-Lateral Row (Machine)", "upper_back", ["lats"], "machine"],
  ["d54", "Y Raise (Dumbbell)", "shoulders", ["upper_back"], "dumbbell"],
  ["d55", "Quarter Squat (Barbell)", "quadriceps", ["glutes"], "barbell"],
  ["d56", "X Band Walk", "abductors", ["glutes"], "other"],
];

export const DEMO_TEMPLATES: TemplateLite[] = LIB.map(([id, title, primary, secondary, equipment]) => ({
  id,
  title,
  primary,
  secondary,
  equipment,
  custom: false,
}));

const byTitle = new Map(DEMO_TEMPLATES.map((t) => [t.title, t]));

// Exercise pools per split: [title, base kg (0 = bodyweight), rep schemes]
type Slot = [title: string, baseKg: number, schemes: number[][]];
const HEAVY = [[5, 5, 5], [3, 3, 3], [5, 5, 5, 5], [8, 8, 8], [6, 6, 6], [1, 1], [2, 2, 2], [4, 4, 4]];
const MID = [[8, 8, 8], [10, 10, 10], [12, 12, 12], [6, 6, 6], [9, 9, 9], [10, 8, 6]];
const LIGHT = [[12, 12, 12], [15, 15, 15], [10, 10, 10], [20, 20], [12, 10, 8], [15, 12], [11, 11], [14, 14], [16, 16], [18, 15]];

const SPLITS: { name: string; slots: Slot[] }[] = [
  {
    name: "Push Day",
    slots: [
      ["Bench Press (Barbell)", 80, HEAVY],
      ["Incline Bench Press (Dumbbell)", 28, MID],
      ["Overhead Press (Barbell)", 47.5, MID],
      ["Lateral Raise (Dumbbell)", 10, LIGHT],
      ["Cable Fly Crossovers", 15, LIGHT],
      ["Triceps Pushdown", 25, LIGHT],
      ["Skullcrusher (Barbell)", 30, MID],
      ["Arnold Press (Dumbbell)", 18, MID],
      ["Push Up", 0, [[20, 20], [15, 15, 15], [12, 12]]],
    ],
  },
  {
    name: "Pull Day",
    slots: [
      ["Deadlift (Barbell)", 140, HEAVY],
      ["Pull Up", 0, [[8, 8, 7], [6, 6, 6], [10, 8], [5, 5, 5]]],
      ["Lat Pulldown (Cable)", 60, MID],
      ["Seated Cable Row - V Grip (Cable)", 55, MID],
      ["Dumbbell Row", 32, MID],
      ["Face Pull", 20, LIGHT],
      ["EZ Bar Biceps Curl", 30, MID],
      ["Hammer Curl (Dumbbell)", 14, LIGHT],
      ["Shrug (Dumbbell)", 30, LIGHT],
      ["T Bar Row", 50, MID],
      ["Chin Up", 0, [[8, 8], [6, 6, 6]]],
    ],
  },
  {
    name: "Leg Day",
    slots: [
      ["Squat (Barbell)", 110, HEAVY],
      ["Romanian Deadlift (Barbell)", 90, MID],
      ["Leg Press (Machine)", 180, MID],
      ["Leg Extension (Machine)", 50, LIGHT],
      ["Lying Leg Curl (Machine)", 40, LIGHT],
      ["Standing Calf Raise (Machine)", 70, LIGHT],
      ["Bulgarian Split Squat", 16, MID],
      ["Hip Thrust (Barbell)", 100, MID],
      ["Walking Lunge (Dumbbell)", 16, [[10, 10], [12, 12], [20, 20]]],
      ["Hanging Leg Raise", 0, [[12, 12], [10, 10, 10], [15, 15]]],
    ],
  },
  {
    name: "Full Body",
    slots: [
      ["Front Squat", 80, HEAVY],
      ["Incline Bench Press (Dumbbell)", 26, MID],
      ["Chin Up", 0, [[8, 8], [6, 6, 6]]],
      ["Goblet Squat", 24, LIGHT],
      ["Kettlebell Swing", 24, LIGHT],
      ["Ab Wheel", 0, [[10, 10], [12, 12]]],
      ["Crunch", 0, [[20, 20], [15, 15]]],
      ["Farmers Walk", 32, [[1, 1, 1]]],
      ["Upright Row (Cable)", 30, LIGHT],
      ["Preacher Curl (Barbell)", 25, MID],
      ["V Up", 0, [[15, 15], [12, 12]]],
      ["Jump Squat", 0, [[10, 10], [8, 8, 8]]],
    ],
  },
];

// Rarely logged extras, sprinkled in to fill some letters.
const RARE: Slot[] = [
  ["Muscle Up", 0, [[3, 3], [2, 2, 2]]],
  ["Nordic Hamstring Curl", 0, [[5, 5], [6, 6]]],
  ["Wrist Curl (Barbell)", 20, [[15, 15], [20, 20]]],
  ["Hip Adduction (Machine)", 50, [[15, 15]]],
  ["Y Raise (Dumbbell)", 4, [[12, 12]]],
];

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WEEKDAY_HOURS = [6, 6, 7, 7, 7, 12, 12, 17, 18, 18, 18, 19, 19, 20];
const WEEKEND_HOURS = [9, 10, 10, 11, 14, 15, 16];

function roundTo(kg: number, step: number) {
  return Math.round(kg / step) * step;
}

function buildExercises(split: { slots: Slot[] }, r: () => number, progress: number, extra: boolean): ExerciseSummary[] {
  const n = 4 + Math.floor(r() * 3);
  const slots = [...split.slots].sort(() => r() - 0.5).slice(0, n);
  // Keep the main lift first.
  if (!slots.includes(split.slots[0])) slots[0] = split.slots[0];
  if (extra) slots.push(RARE[Math.floor(r() * RARE.length)]);
  return slots.map(([title, base, schemes]) => {
    const t = byTitle.get(title)!;
    const scheme = schemes[Math.floor(r() * schemes.length)];
    const work = scheme.map((reps) => {
      const weight = base
        ? roundTo(base * progress * (1 - (reps - 5) * 0.025), base >= 20 ? 2.5 : 1)
        : null;
      return { type: "normal" as const, reps, weightKg: weight, durationS: null };
    });
    const warm = base >= 40
      ? [{ type: "warmup" as const, reps: 13, weightKg: roundTo(base * 0.4, 2.5), durationS: null }]
      : [];
    return { templateId: t.id, title, sets: [...warm, ...work] };
  });
}

export function demoWorkouts(now: Date = new Date()): WorkoutSummary[] {
  const r = rng(42);
  const out: WorkoutSummary[] = [];
  const days = 720;
  let splitIdx = 0;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  // Current week: three sessions on recent days, so Muscle Map looks alive but unfinished.
  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const thisWeekPlan = [
    { split: 0, hour: 7 },
    { split: 1, hour: 18 },
    { split: 2, hour: 12 },
  ];

  for (let d = days; d >= 1; d--) {
    const day = new Date(today);
    day.setDate(day.getDate() - d);
    if (day >= weekStart) break;
    const dow = day.getDay();
    const weekend = dow === 0 || dow === 6;
    if (r() > (weekend ? 0.35 : 0.55)) continue;
    const hours = weekend ? WEEKEND_HOURS : WEEKDAY_HOURS;
    const hour = hours[Math.floor(r() * hours.length)];
    const start = new Date(day);
    start.setHours(hour, Math.floor(r() * 50), 0, 0);
    const split = SPLITS[splitIdx++ % SPLITS.length];
    const progress = 0.8 + 0.2 * (1 - d / days);
    out.push({
      id: `demo-${d}`,
      title: split.name,
      start: start.toISOString(),
      exercises: buildExercises(split, r, progress, r() < 0.06),
    });
  }
  // A couple of odd-hour sessions, for the Clock board.
  for (const [ago, hour] of [[200, 5], [90, 21], [400, 14]] as const) {
    const s = new Date(today);
    s.setDate(s.getDate() - ago);
    s.setHours(hour, 15, 0, 0);
    out.push({ id: `demo-odd-${ago}`, title: hour < 8 ? "Early Session" : "Late Session", start: s.toISOString(), exercises: buildExercises(SPLITS[3], r, 0.95, false) });
  }

  // The showcase: sessions that fill every square but one per board (19 reps, Z, neck and the small
  // hours stay ghosts), so the demo opens with as many BINGO lines as it can. Days ago, hour, title,
  // and [exercise, kg (0 = bodyweight), reps of each set].
  const SHOWCASE: [number, number, string, [string, number, number[]][]][] = [
    [10, 8, "Morning Accessories", [["Quarter Squat (Barbell)", 100, [13, 13, 13]], ["Back Extension (Hyperextension)", 0, [15, 15]], ["Hip Adduction (Machine)", 50, [17, 17]]]],
    [17, 13, "Lunch Pump", [["X Band Walk", 0, [20, 20]], ["Y Raise (Dumbbell)", 4, [12, 12]], ["Nordic Hamstring Curl", 0, [5, 5]], ["Good Morning (Barbell)", 50, [10, 10]]]],
    [24, 22, "Late Session", [["Muscle Up", 0, [3, 3]], ["Wrist Curl (Barbell)", 20, [15, 15]], ["Shrug (Dumbbell)", 30, [12, 12]]]],
    [31, 14, "Afternoon Arms", [["Preacher Curl (Barbell)", 25, [10, 10]], ["Triceps Pushdown", 25, [12, 12]]]],
    [38, 23, "Late Session", [["Hip Abduction (Machine)", 40, [15, 15]], ["Standing Calf Raise (Machine)", 70, [20, 20]], ["Jump Squat", 0, [10, 10]]]],
  ];
  for (const [ago, hour, title, list] of SHOWCASE) {
    const s = new Date(today);
    s.setDate(s.getDate() - ago);
    s.setHours(hour, 20, 0, 0);
    out.push({
      id: `demo-show-${ago}`,
      title,
      start: s.toISOString(),
      exercises: list.map(([name, kg, reps]) => ({
        templateId: byTitle.get(name)!.id,
        title: name,
        sets: reps.map((n) => ({ type: "normal" as const, reps: n, weightKg: kg || null, durationS: null })),
      })),
    });
  }

  const latest = new Date(now.getTime() - 60 * 60 * 1000);
  thisWeekPlan.forEach((p, i) => {
    const s = new Date(weekStart);
    s.setDate(s.getDate() + i * 2);
    s.setHours(p.hour, 10, 0, 0);
    const start = s > latest ? new Date(latest.getTime() - (thisWeekPlan.length - i) * 3 * 60 * 60 * 1000) : s;
    if (start < weekStart) start.setTime(weekStart.getTime() + i * 60 * 60 * 1000);
    out.push({
      id: `demo-week-${i}`,
      title: SPLITS[p.split].name,
      start: start.toISOString(),
      exercises: buildExercises(SPLITS[p.split], r, 1, false),
    });
  });

  return out.sort((a, b) => (a.start < b.start ? 1 : -1));
}

export function demoData(now: Date = new Date()): BingoData {
  return {
    user: { username: "demo.lifter", profilePic: null, weightUnit: "kg" },
    workouts: demoWorkouts(now),
    templates: DEMO_TEMPLATES,
  };
}
