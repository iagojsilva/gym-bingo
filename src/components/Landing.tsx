import Link from "next/link";
import { ghostStatus } from "@/lib/ghost.ts";

const PREVIEW = [
  ["A", "Arnold Press"], ["B", "Bench Press"], ["C", "Cable Fly"], ["D", "Deadlift"],
  ["E", "EZ Bar Curl"], ["F", "Face Pull"], ["G", "Goblet Squat"], ["H", "Hip Thrust"],
  ["Q", null], ["R", "Romanian DL"], ["S", "Squat"], ["X", null],
] as const;

export default function Landing({ error }: { error: string | null }) {
  return (
    <main className="app landing">
      <header className="top">
        <div className="who">
          <span className="avatar">B</span>
          <div className="handle">Gym Bingo</div>
        </div>
      </header>

      <h1 className="hero">
        Your training,
        <br />
        as a <em>bingo</em> card.
      </h1>
      <p className="lede">
        Connect Hevy and every set you log stamps a square. Play by year, two months, month or week. The empty
        squares give you a reason to go back.
      </p>

      {error && <p className="notice">{error}</p>}

      <div className="grid g-az preview" style={{ gridTemplateColumns: "repeat(4, 1fr)" }} aria-hidden>
        {PREVIEW.map(([letter, ex]) => (
          <div key={letter} className={`sq ${ex ? "done" : "miss"}`}>
            <span className="lbl">{letter}</span>
            <span className="tile-sub">{ex ?? ghostStatus("az", letter)}</span>
          </div>
        ))}
      </div>

      <ul className="boards-list">
        <li><b>🔢 Rep Bingo</b> A set of every rep count from 1 to 20.</li>
        <li><b>🔤 Gym Alphabet</b> An exercise for every letter.</li>
        <li><b>💪 Muscle Map</b> Every muscle group.</li>
        <li><b>⏰ Gym Clock</b> A workout in every hour of the day.</li>
      </ul>

      <a className="cta" href="/api/auth/login">Connect Hevy</a>
      <Link className="ghost-btn" href="/demo">Try the demo first</Link>

      <p className="fine">
        Read-only: Gym Bingo reads your workouts and exercises, and never changes anything in your Hevy.
        Independent companion app, not operated or endorsed by Hevy. <Link href="/privacy">Privacy</Link>
      </p>
    </main>
  );
}
