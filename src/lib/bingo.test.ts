import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allBoards,
  alphabetBoard,
  clockBoard,
  convertLoad,
  encodeBoard,
  firstLetter,
  completeLines,
  effectiveLines,
  cardLinesFor,
  libraryMatchesLog,
  lineNamesFor,
  MUSCLES,
  muscleBoard,
  oldestOffset,
  periodFor,
  repBoard,
  roundLoad,
} from "./bingo.ts";
import { demoData, demoNow } from "./demo.ts";
import type { WorkoutSummary } from "./types.ts";

const NOW = new Date("2026-12-17T15:00:00"); // a Thursday

function w(id: string, start: string, title: string, ex: [string, string, [number, number | null, string?][]][]): WorkoutSummary {
  return {
    id,
    title,
    start: new Date(start).toISOString(),
    exercises: ex.map(([templateId, t, sets]) => ({
      templateId,
      title: t,
      sets: sets.map(([reps, weightKg, type]) => ({ type: (type ?? "normal") as "normal", reps, weightKg, durationS: null })),
    })),
  };
}

test("rep board ignores warm-ups and out-of-range reps", () => {
  const b = repBoard(
    [w("1", "2026-12-01T18:00:00", "Push", [["t1", "Bench Press (Barbell)", [[5, 80], [13, 40, "warmup"], [25, 20]]]])],
    { unit: "kg", range: "month", now: NOW },
  );
  assert.equal(b.squares[4].done, true);
  assert.equal(b.squares[12].done, false, "warm-up set of 13 must not count");
  assert.equal(b.filled, 1);
  assert.match(b.squares[4].detail!, /Bench Press \(Barbell\) 80 kg × 5/);
});

test("rep board hint converts load to the missing rep count", () => {
  const b = repBoard(
    [w("1", "2026-12-01T18:00:00", "Pull", [["t1", "Lateral Raise (Dumbbell)", [[12, 12]]]])],
    { unit: "kg", range: "month", now: NOW },
  );
  const sq13 = b.squares[12];
  assert.equal(sq13.done, false);
  assert.match(sq13.hint!, /Lateral Raise \(Dumbbell\) 12 kg × 13/);
  assert.ok(b.nextUp?.includes("13") || b.nextUp?.includes("11"));
});

test("rep board counts completed rows and columns", () => {
  const sets: [number, number | null][] = Array.from({ length: 20 }, (_, i) => [i + 1, 50]);
  const b = repBoard([w("1", "2026-12-01T18:00:00", "All", [["t1", "Squat", sets]])], { unit: "kg", range: "month", now: NOW });
  assert.equal(b.filled, 20);
  assert.equal(b.lines, 4 + 5);
});

test("load helpers", () => {
  assert.equal(roundLoad(81, "kg"), 80);
  assert.equal(roundLoad(11.4, "kg"), 11);
  assert.ok(Math.abs(convertLoad(100, 5, 5) - 100) < 1e-9);
  assert.ok(convertLoad(100, 5, 10) < 100);
});

test("first letter handles accents and leading symbols", () => {
  assert.equal(firstLetter("Élévation latérale"), "E");
  assert.equal(firstLetter("21s Curl"), "S");
  assert.equal(firstLetter("123"), null);
});

test("alphabet board suggests library exercises for missing letters", () => {
  const data = demoData(NOW);
  const b = alphabetBoard(data.workouts, data.templates, { range: "year", now: NOW });
  const z = b.squares.find((s) => s.label === "Z")!;
  assert.equal(z.done, false);
  assert.match(z.hint!, /Zercher Squat/);
  const b2 = b.squares.find((s) => s.label === "B")!;
  assert.equal(b2.done, true);
  // No Z anywhere in the library: a custom exercise is the way.
  const noZ = alphabetBoard(data.workouts, data.templates.filter((t) => !t.title.startsWith("Z")), { range: "year", now: NOW });
  assert.match(noZ.squares.find((s) => s.label === "Z")!.hint!, /custom one counts/);
});

test("muscle board covers only the selected week", () => {
  const data = demoData(NOW);
  const thisWeek = muscleBoard(data.workouts, data.templates, { unit: "kg", range: "week", now: NOW });
  assert.ok(thisWeek.filled > 0 && thisWeek.filled < 17, `filled=${thisWeek.filled}`);
  const neck = thisWeek.squares.find((s) => s.key === "neck")!;
  assert.equal(neck.done, false);
  assert.match(neck.hint!, /Lying Neck Extension/);
  assert.ok(thisWeek.extra?.startsWith("Best week ever"));
  const thisYear = muscleBoard(data.workouts, data.templates, { unit: "kg", range: "year", now: NOW });
  assert.ok(thisYear.filled > thisWeek.filled, "a year should cover more muscles than a week");
  assert.ok(thisYear.extra?.startsWith("Best year ever"));
});

test("clock board uses local start hour", () => {
  const b = clockBoard([w("1", "2026-12-01T05:30:00", "Early", [["t1", "Squat", [[5, 100]]]])], { range: "month", now: NOW });
  assert.equal(b.squares[5].done, true);
  assert.equal(b.filled, 1);
  assert.match(b.nextUp!, /Easiest next: (4am|6am)/);
  const nextMonth = clockBoard([w("1", "2026-12-01T05:30:00", "Early", [["t1", "Squat", [[5, 100]]]])], { range: "week", now: NOW });
  assert.equal(nextMonth.filled, 0, "a workout two weeks ago is outside this week");
});

test("demo data produces lively but unfinished boards", () => {
  const data = demoData(NOW);
  const boards = allBoards(data.workouts, data.templates, { unit: "kg", range: "year", now: NOW });
  assert.deepEqual(boards.reps.squares.filter((s) => !s.done).map((s) => s.label), ["19"]);
  assert.ok(boards.az.filled >= 22 && boards.az.filled < 26, `az=${boards.az.filled}`);
  assert.ok(boards.clock.filled >= 12 && boards.clock.filled < 24, `clock=${boards.clock.filled}`);
  assert.equal(encodeBoard(boards.reps).length, 20);
});

test("periods: year by default, then two-month block, month, week", () => {
  assert.equal(periodFor({ now: NOW }).label, "This year");
  const wk = periodFor({ range: "week", now: NOW });
  assert.equal(wk.start.getDay(), 1, "weeks start on Monday");
  assert.equal(wk.start.getDate(), 14);
  assert.equal(wk.label, "This week");
  assert.equal(periodFor({ range: "week", offset: 1, now: NOW }).label, "Last week");
  assert.equal(periodFor({ range: "week", offset: 2, now: NOW }).label, "Week of Nov 30");

  const m = periodFor({ range: "month", offset: 2, now: NOW });
  assert.equal(m.label, "October 2026");
  assert.equal(m.phrase, "in October 2026");

  const two = periodFor({ range: "2months", now: NOW });
  assert.equal(two.start.getMonth(), 10, "Dec falls in the Nov–Dec block");
  assert.equal(two.end.getFullYear(), 2027);
  assert.equal(periodFor({ range: "2months", offset: 2, now: NOW }).label, "Jul–Aug 2026");

  const y = periodFor({ range: "year", offset: 1, now: NOW });
  assert.equal(y.label, "Last year");
  assert.equal(y.start.getFullYear(), 2025);
});

test("week view only stamps this week's sets; hints still use all history", () => {
  const data = demoData(NOW);
  const week = allBoards(data.workouts, data.templates, { unit: "kg", range: "week", now: NOW });
  const year = allBoards(data.workouts, data.templates, { unit: "kg", range: "year", now: NOW });
  assert.ok(week.reps.filled > 0 && week.reps.filled < year.reps.filled, `week=${week.reps.filled}`);
  const missing = week.reps.squares.find((s) => !s.done && s.label === "5");
  if (missing) assert.match(missing.hint!, /done it before/);
  assert.ok(oldestOffset("week", data.workouts, NOW) > 90);
  assert.equal(oldestOffset("year", data.workouts, NOW), 2);
});

test("non-English Hevy: no English library names in hints", () => {
  const templates = [
    { id: "t1", title: "Bench Press (Barbell)", primary: "chest", secondary: [], equipment: "barbell", custom: false },
    { id: "t2", title: "Face Pull", primary: "shoulders", secondary: [], equipment: "cable", custom: false },
    { id: "t3", title: "Lying Neck Extension", primary: "neck", secondary: [], equipment: "plate", custom: false },
  ];
  const logged = [w("1", "2026-12-15T18:00:00", "Treino", [["t1", "Supino Reto (Barra)", [[8, 80]]]])];
  assert.equal(libraryMatchesLog(logged, templates), false);
  const az = alphabetBoard(logged, templates, { range: "year", now: NOW });
  const f = az.squares.find((s) => s.label === "F")!;
  assert.doesNotMatch(f.hint!, /Face Pull/);
  assert.match(f.hint!, /Search Hevy's exercise list/);
  const mm = muscleBoard(logged, templates, { unit: "kg", range: "year", now: NOW });
  assert.doesNotMatch(mm.squares.find((s) => s.key === "neck")!.hint!, /Lying Neck/);
  // English Hevy keeps library suggestions.
  const en = [w("2", "2026-12-15T18:00:00", "Push", [["t1", "Bench Press (Barbell)", [[8, 80]]]])];
  assert.equal(libraryMatchesLog(en, templates), true);
  assert.match(alphabetBoard(en, templates, { range: "year", now: NOW }).squares.find((s) => s.label === "F")!.hint!, /Face Pull/);
});

test("callable lines: rows and columns on Rep Bingo, rows of letters on A–Z", () => {
  const sets: [number, number | null][] = [1, 2, 3, 4, 5].map((r) => [r, 50]);
  const reps = repBoard([w("1", "2026-12-01T18:00:00", "Row", [["t1", "Squat", sets]])], { unit: "kg", range: "month", now: NOW });
  assert.deepEqual(completeLines(reps), [0], "first row (1-5) is complete");
  assert.equal(effectiveLines(reps).length, 4 + 5);
  const data = demoData(NOW);
  const az = alphabetBoard(data.workouts, data.templates, { range: "year", now: NOW });
  assert.equal(effectiveLines(az).length, 7);
  const z = az.squares.findIndex((s) => s.label === "Z");
  assert.ok(!completeLines(az).some((i) => effectiveLines(az)[i].includes(z)), "Y–Z isn't complete while Z is a ghost");
});

test("share card verdicts fit one line and stay the same for the same card", async () => {
  const { verdict, VERDICT_MAX, ALL_FIXED_LINES } = await import("./verdict.ts");
  const { BOARD_META } = await import("./bingo.ts");
  for (const line of ALL_FIXED_LINES) assert.ok(line.length <= VERDICT_MAX, line);
  for (const id of ["reps", "az", "muscles", "clock"] as const) {
    const n = BOARD_META[id].labels.length;
    // Every count of missing squares, missing from the start, the end and the middle.
    for (let missing = 0; missing <= n; missing++) {
      for (const at of [0, n - missing, Math.floor((n - missing) / 2)]) {
        const s = [...Array(n)].map((_, i) => (i >= at && i < at + missing ? "0" : "1")).join("");
        const v = verdict(id, s);
        assert.ok(v.length > 0 && v.length <= VERDICT_MAX, `${id} ${s}: ${v}`);
        assert.equal(verdict(id, s), v);
      }
    }
  }
  assert.match(verdict("az", "1".repeat(16) + "0" + "1".repeat(9)), /Q/);
  assert.match(verdict("reps", "1".repeat(20)), /^FULL CARD/);
  assert.match(verdict("clock", "0".repeat(24)), /Blank|Nothing/);
});

test("ghost statuses fit the smallest tile and stay put", async () => {
  const { ghostStatus, GHOST_STATUSES, GHOST_MAX } = await import("./ghost.ts");
  for (const s of GHOST_STATUSES) assert.ok(s.length <= GHOST_MAX, s);
  assert.equal(ghostStatus("az", "Q"), ghostStatus("az", "Q"));
  // Different squares get a mix of statuses, not all the same one.
  const az = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((l) => ghostStatus("az", l));
  assert.ok(new Set(az).size >= 8);
  // Empty squares on real boards carry their status.
  const data = demoData(NOW);
  const boards = allBoards(data.workouts, data.templates, { unit: "kg", range: "year", now: NOW });
  const empty = Object.values(boards).flatMap((b) => b.squares.filter((sq) => !sq.done));
  assert.ok(empty.length > 0);
  for (const sq of empty) assert.ok(GHOST_STATUSES.includes(sq.sub ?? ""), `${sq.label}: ${sq.sub}`);
});

test("share cards and boards agree on where the BINGO lines are", async () => {
  const { lineDefsFor } = await import("./bingo.ts");
  const data = demoData(NOW);
  const boards = allBoards(data.workouts, data.templates, { unit: "kg", range: "year", now: NOW });
  for (const b of Object.values(boards)) {
    assert.deepEqual(b.lineDefs, lineDefsFor(b.id), b.id);
    assert.deepEqual(effectiveLines(b), cardLinesFor(b.id), b.id);
  }
  assert.equal(cardLinesFor("reps").length, 9, "4 rows and 5 columns");
  assert.equal(cardLinesFor("clock").length, 4, "4 rows");
  assert.equal(cardLinesFor("az").length, 7, "A–D … U–X, then Y–Z");
  assert.equal(cardLinesFor("muscles").length, 6, "push, pull, legs, leg day extras, the forgotten ones, core");
  assert.deepEqual(cardLinesFor("az").at(-1), [24, 25]);
  assert.deepEqual(lineNamesFor("az").at(-1), "Y–Z");
  assert.equal(lineNamesFor("muscles").length, cardLinesFor("muscles").length);
  assert.equal(lineNamesFor("reps").length, 9);
  assert.equal(lineNamesFor("clock").length, 4);
});

test("muscle rows group the muscles by theme", () => {
  const rows = cardLinesFor("muscles").map((r) => r.map((i) => MUSCLES[i].key));
  assert.deepEqual(rows[0], ["chest", "shoulders", "triceps"], "Push");
  assert.deepEqual(rows[1], ["lats", "upper_back", "biceps"], "Pull");
  assert.deepEqual(rows[2], ["quadriceps", "hamstrings", "glutes"], "Legs");
  assert.equal(new Set(MUSCLES.map((m) => m.key)).size, 17);
});

test("the demo opens with every BINGO line it can, one ghost per board", () => {
  const now = demoNow();
  const data = demoData(now);
  const boards = allBoards(data.workouts, data.templates, { unit: "kg", range: "year", now });
  const ghosts = (b: { squares: { done: boolean; label: string }[] }) => b.squares.filter((s) => !s.done).map((s) => s.label);
  assert.deepEqual(ghosts(boards.reps), ["19"]);
  assert.deepEqual(ghosts(boards.az), ["Z"]);
  assert.deepEqual(ghosts(boards.muscles), ["Neck"]);
  assert.deepEqual(ghosts(boards.clock), ["12am", "1am", "2am", "3am", "4am"]);
  assert.equal(completeLines(boards.reps).length, 7);
  assert.equal(completeLines(boards.az).length, 6);
  assert.equal(completeLines(boards.muscles).length, 5);
  assert.equal(completeLines(boards.clock).length, 3);
});
