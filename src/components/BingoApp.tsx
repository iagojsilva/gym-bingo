"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  allBoards,
  completeLines,
  effectiveLines,
  encodeBoard,
  lineNamesFor,
  oldestOffset,
  periodFor,
  RANGES,
  type Board,
  type BoardId,
  type RangeKind,
} from "@/lib/bingo.ts";
import type { BingoData } from "@/lib/types.ts";
import { celebrate } from "@/lib/celebrate.ts";
import { preloadCard, shareCard } from "@/lib/shareCard.ts";

// Called lines are remembered per user, board and period in this browser.
function loadClaimed(key: string): number[] {
  try {
    const raw = window.localStorage.getItem(key);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((n): n is number => typeof n === "number") : [];
  } catch {
    return [];
  }
}
function saveClaimed(key: string, lines: number[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(lines));
  } catch {
    // Private mode or storage full: the highlight just won't persist.
  }
}

const TABS: { id: BoardId; label: string }[] = [
  { id: "reps", label: "Reps" },
  { id: "az", label: "A–Z" },
  { id: "muscles", label: "Muscles" },
  { id: "clock", label: "Clock" },
];

export default function BingoApp({
  data,
  mode,
  onRefresh,
  onSignOut,
  refreshing,
  now,
}: {
  data: BingoData;
  mode: "demo" | "live";
  onRefresh?: () => void;
  onSignOut?: () => void;
  refreshing?: boolean;
  /** The date the boards are for. Default: now. The demo pins one, so its year is always full. */
  now?: Date;
}) {
  const [tab, setTab] = useState<BoardId>("reps");
  const [range, setRange] = useState<RangeKind>("year");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);
  // A note about the last share attempt, for the card it was about.
  const [shareNote, setShareNote] = useState<{ url: string; text: string } | null>(null);
  const [invite, setInvite] = useState<{ title: string; text: string; card: string; board: Board } | null>(null);
  const [picFailed, setPicFailed] = useState(false);
  const [claimedMap, setClaimedMap] = useState<Record<string, number[]>>({});

  const period = useMemo(() => periodFor({ range, offset, now }), [range, offset, now]);
  const maxOffset = useMemo(() => oldestOffset(range, data.workouts, now), [range, data.workouts, now]);
  const boards = useMemo(
    () => allBoards(data.workouts, data.templates, { unit: data.user.weightUnit, range, offset, now }),
    [data, range, offset, now],
  );
  const board = boards[tab];
  const totals = Object.values(boards).reduce(
    (acc, b) => ({ filled: acc.filled + b.filled, total: acc.total + b.total }),
    { filled: 0, total: 0 },
  );

  // Lines: complete ones blink until BINGO is called; called ones stay highlighted.
  // BingoApp only renders on the client (after data loads), so reading localStorage here is safe.
  const who = mode === "demo" ? "demo" : data.user.username;
  // v2 for A–Z and Muscles: their line 0 was the full card before they had rows.
  const version = board.id === "az" || board.id === "muscles" ? "v2" : "v1";
  const claimKey = `gb:called:${version}:${who}:${board.id}:${range}:${period.start.getTime()}`;
  // The demo never saves calls, so a refresh brings the BINGO button back for testing.
  const persist = mode === "live";
  const claimed = new Set(claimedMap[claimKey] ?? (persist ? loadClaimed(claimKey) : []));
  const lines = effectiveLines(board);
  const complete = completeLines(board);
  const called = complete.filter((i) => claimed.has(i));
  const ready = complete.filter((i) => !claimed.has(i));
  const inLine = new Set(called.flatMap((i) => lines[i]));
  const blinking = new Set(ready.flatMap((i) => lines[i]).filter((i) => !inLine.has(i)));
  const fullCard = board.filled === board.total;
  // Named lines read better than counts ("Legs and Core ready."); Rep Bingo's rows and columns don't.
  const names = lineNamesFor(board.id);
  const named = (ix: number[]) =>
    board.id !== "reps" && ix.length <= 3 ? listOf(ix.map((i) => names[i])) : null;

  function callBingo() {
    const next = [...new Set([...claimed, ...ready])];
    if (persist) saveClaimed(claimKey, next);
    setClaimedMap((m) => ({ ...m, [claimKey]: next }));
    // One burst per line called (BINGO ×4 pops four times).
    const lastBurst = celebrate(ready.length);
    // Halfway through the last burst, invite them to share the board they just completed.
    // In the demo the button also works with no line ready, just to try the celebration.
    const practice = ready.length === 0;
    const title = practice ? "BINGO!" : fullCard ? "Full card!" : `BINGO${ready.length > 1 ? ` ×${ready.length}` : "!"}`;
    const what = practice
      ? `Demo ${board.title}: ${board.filled}/${board.total}, ${period.phrase}.`
      : fullCard
        ? `Your whole ${board.title} card, ${period.phrase}.`
        : `${named(ready) ?? `${ready.length} new line${ready.length > 1 ? "s" : ""}`} on your ${board.title}, ${period.phrase}.`;
    // The card shows every line called so far, including the ones just called.
    const snapshot = { title, text: `${what} Show it off?`, card: cardUrl(board, [...called, ...ready]), board };
    preloadCard(snapshot.card).catch(() => {});
    window.setTimeout(() => setInvite(snapshot), lastBurst + 1100);
  }
  const sq = selected != null ? board.squares[selected] : null;
  const initial = (mode === "demo" ? "demo" : data.user.username).slice(0, 1).toUpperCase();

  function pickRange(r: RangeKind) {
    setRange(r);
    setOffset(0);
    setSelected(null);
  }
  function move(delta: number) {
    setOffset((o) => Math.min(maxOffset, Math.max(0, o + delta)));
    setSelected(null);
  }

  /** `lines`: indexes of the called lines, stamped BINGO on the card. */
  function cardUrl(b: Board, lines: number[] = called) {
    const q = new URLSearchParams({ b: b.id, s: encodeBoard(b), r: period.label });
    if (lines.length) q.set("l", [...lines].sort((x, y) => x - y).join(","));
    // Real boards ask for the Hevy profile picture; the server reads it from the session.
    if (mode !== "demo" && data.user.profilePic) q.set("me", "1");
    // Each stamped tile's small text (exercise, set count or workout count), as in the app.
    q.set("n", b.squares.map((sq) => (sq.done ? (sq.sub ?? "") : "").replace(/\|/g, "/")).join("|"));
    return `/api/card?${q}`;
  }

  // Preload the card for the board on screen, so Share opens the share sheet without waiting.
  const currentCard = cardUrl(board);
  useEffect(() => {
    const t = window.setTimeout(() => preloadCard(currentCard).catch(() => {}), 600);
    return () => window.clearTimeout(t);
  }, [currentCard]);

  /** Returns false when the user needs to tap Share again. */
  /** Tells the event log how a share went: board and outcome only, nothing about the user. */
  function reportShare(b: Board, outcome: string, via: "button" | "invite") {
    const body = JSON.stringify({ kind: "share", board: b.id, outcome, via, demo: mode === "demo" });
    fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true })
      .catch(() => {});
  }

  async function share(b: Board, via: "button" | "invite", url = cardUrl(b)): Promise<boolean> {
    setSharing(true);
    setShareNote(null);
    try {
      const title = `My ${b.title}, ${period.phrase}: ${b.filled}/${b.total}`;
      const outcome = await shareCard(url, {
        fileName: `gym-bingo-${b.id}.png`,
        title,
        text: `${title} on Gym Bingo`,
      });
      reportShare(b, outcome, via);
      if (outcome === "retry") {
        setShareNote({ url, text: "Your card is ready. Tap share again." });
        return false;
      }
      if (outcome === "downloaded") {
        setShareNote({ url, text: "This browser can't open the share sheet, so your card was saved instead." });
      }
      return true;
    } catch {
      reportShare(b, "failed", via);
      setShareNote({ url, text: "Couldn't make your card. Try again in a moment." });
      return false;
    } finally {
      setSharing(false);
    }
  }

  return (
    <main className="app">
      <header className="top">
        <div className="who">
          <span className="avatar">
            {data.user.profilePic && !picFailed ? (
              // Hevy profile pictures live on third-party hosts (e.g. Google), so a plain img avoids
              // listing every host in next.config. 96px source, shown at 40px.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.user.profilePic}
                alt=""
                width={40}
                height={40}
                referrerPolicy="no-referrer"
                onError={() => setPicFailed(true)}
              />
            ) : (
              initial
            )}
          </span>
          <div className="handle">{mode === "demo" ? "@demo.lifter" : `@${data.user.username}`}</div>
        </div>
        <label className="range-pick">
          <span className="sr-only">Period</span>
          <select value={range} onChange={(e) => pickRange(e.target.value as RangeKind)}>
            {RANGES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </header>

      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? "on" : ""}
            onClick={() => {
              setTab(t.id);
              setSelected(null);
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <section className="board">
        <div className="period">
          <button aria-label="Earlier" disabled={offset >= maxOffset} onClick={() => move(1)}>
            ‹
          </button>
          <span title={period.dates}>{period.label}</span>
          <button aria-label="Later" disabled={offset === 0} onClick={() => move(-1)}>
            ›
          </button>
          {ready.length > 0 ? (
            <button className="bingo-btn" onClick={callBingo}>
              {fullCard ? "BINGO! Full card" : `BINGO!${ready.length > 1 ? ` ×${ready.length}` : ""}`}
            </button>
          ) : mode === "demo" && called.length === 0 ? (
            // Demo only: every board gets a BINGO button, so the celebration can be tried anywhere.
            <button className="bingo-btn" onClick={callBingo} title="Demo: try the celebration">
              BINGO!
            </button>
          ) : called.length > 0 ? (
            <span className="bingo-chip" title={fullCard ? "Full card" : `${called.length} line${called.length > 1 ? "s" : ""}`}>
              {fullCard ? "FULL CARD" : `BINGO${called.length > 1 ? ` ×${called.length}` : ""}`}
            </span>
          ) : null}
        </div>
        <h1 className="title">
          My {board.title.toLowerCase()}: <em>{board.filled}/{board.total}</em>
        </h1>
        <p className="sub">{board.subtitle}</p>

        <div className={`grid g-${board.id}`} style={{ gridTemplateColumns: `repeat(${board.cols}, 1fr)` }}>
          {board.squares.map((s, i) => (
            <button
              key={s.key}
              className={["sq", s.done ? "done" : "miss", inLine.has(i) ? "line" : blinking.has(i) ? "ready" : "", selected === i ? "sel" : ""].join(" ")}
              onClick={() => setSelected(selected === i ? null : i)}
              aria-label={`${s.label}: ${s.done ? "stamped" : "empty"}`}
            >
              <span className="lbl">{s.label}</span>
              {s.sub && <span className="tile-sub">{s.sub}</span>}
            </button>
          ))}
        </div>

        <div className="note" aria-live="polite">
          {sq ? (
            sq.done ? (
              <>
                <b className="lime">{sq.label} ✓</b> {sq.detail}
              </>
            ) : (
              <>
                <b className="lime">
                  👻 {sq.label} · {sq.quip}
                </b>{" "}
                {sq.sub && <i className="ghost-status">“{sq.sub}”</i>}{" "}
                {sq.hint}
              </>
            )
          ) : ready.length > 0 ? (
            <>
              <b className="lime">
                {fullCard ? "Full card!" : `${named(ready) ?? `${ready.length} line${ready.length > 1 ? "s" : ""}`} ready.`}
              </b>{" "}
              Hit BINGO! to call {ready.length > 1 ? "them" : "it"}.
            </>
          ) : (
            board.nextUp && <NextUp text={board.nextUp} />
          )}
        </div>
        {!sq && <p className="tap">Tap a square to see what earned it, or how to fill it.</p>}
        {board.extra && <p className="extra">{board.extra}</p>}

        {/* With lines waiting to be called, Share calls them first: the celebration plays, then the
            invite offers the share. (The share sheet can't open after the confetti without a new tap.) */}
        <button
          className="share"
          onClick={() => (ready.length > 0 ? callBingo() : share(board, "button"))}
          disabled={sharing || invite != null}
        >
          {sharing ? "Making your card…" : ready.length > 0 ? "BINGO! & share" : "Share this board"}
        </button>
        {!invite && shareNote?.url === currentCard && (
          <p className="share-note" role="status">
            {shareNote.text}
          </p>
        )}
        <p className="extra center">
          {totals.filled}/{totals.total} squares across all four boards, {period.phrase}
        </p>
      </section>

      <footer className="foot">
        {mode === "live" ? (
          <div className="row">
            <button onClick={onRefresh} disabled={refreshing}>
              {refreshing ? "Syncing…" : "Sync with Hevy"}
            </button>
            <button onClick={onSignOut}>Disconnect</button>
          </div>
        ) : (
          <a className="cta" href="/api/auth/login">
            Connect your Hevy to play
          </a>
        )}
        {mode === "live" && (
          <p className="fine">✓ Synced {data.workouts.length} workouts from Hevy</p>
        )}
        <p className="fine">
          Gym Bingo is an independent companion app. Not operated, sponsored or endorsed by Hevy.{" "}
          <Link href="/privacy">Privacy</Link>
        </p>
      </footer>
      {invite && (
        <ShareInvite
          title={invite.title}
          text={invite.text}
          card={invite.card}
          sharing={sharing}
          note={shareNote?.url === invite.card ? shareNote.text : null}
          onShare={async () => {
            if (await share(invite.board, "invite", invite.card)) setInvite(null);
          }}
          onClose={() => setInvite(null)}
        />
      )}
    </main>
  );
}

function ShareInvite({
  title,
  text,
  card,
  sharing,
  note,
  onShare,
  onClose,
}: {
  title: string;
  text: string;
  card: string;
  sharing: boolean;
  note: string | null;
  onShare: () => void;
  onClose: () => void;
}) {
  const shareRef = useRef<HTMLButtonElement>(null);
  useEffect(() => shareRef.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="invite-backdrop" onClick={onClose}>
      <div
        className="invite"
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="invite-title">{title}</h2>
        <p>{text}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="invite-card" src={card} alt="Your board as a share card" width={216} height={270} />
        <button ref={shareRef} className="share" onClick={onShare} disabled={sharing}>
          {sharing ? "Making your card…" : "Share my board"}
        </button>
        {note && (
          <p className="share-note" role="status">
            {note}
          </p>
        )}
        <button className="invite-later" onClick={onClose}>
          Not now
        </button>
      </div>
    </div>
  );
}

/** Highlights the first sentence of the call to action in lime, like the mock-up. */
function NextUp({ text }: { text: string }) {
  const cut = text.indexOf(". ");
  if (cut === -1) return <b className="lime">{text}</b>;
  return (
    <>
      <b className="lime">{text.slice(0, cut + 1)}</b> {text.slice(cut + 2)}
    </>
  );
}

/** "Push", "Push and Legs", "Push, Pull and Legs". */
function listOf(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
