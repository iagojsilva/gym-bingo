"use client";

import { useCallback, useEffect, useState } from "react";
import BingoApp from "./BingoApp.tsx";
import Landing from "./Landing.tsx";
import type { BingoData } from "@/lib/types.ts";

type State =
  | { kind: "loading" }
  | { kind: "signedOut"; error: string | null }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: BingoData };

const ERRORS: Record<string, string> = {
  denied: "No problem. You can connect whenever you like.",
  state: "That sign-in link expired. Please try again.",
  token: "Hevy didn't accept the sign-in. Please try again.",
  not_configured: "This server isn't connected to Hevy yet. Try the demo meanwhile.",
};

export default function Home() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (force = false) => {
    const res = await fetch(`/api/data${force ? "?refresh=1" : ""}`, { cache: "no-store" });
    if (res.status === 401) {
      const code = new URLSearchParams(window.location.search).get("error");
      setState({ kind: "signedOut", error: code ? ERRORS[code] ?? "Something went wrong." : null });
      return;
    }
    if (res.status === 503) {
      setState({ kind: "error", message: "Hevy is busy right now. Give it a minute and try again." });
      return;
    }
    if (!res.ok) {
      setState({ kind: "error", message: "Couldn't load your workouts. Please try again." });
      return;
    }
    setState({ kind: "ready", data: (await res.json()) as BingoData });
  }, []);

  useEffect(() => {
    // Initial load; load() only sets state after the fetch resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(() => setState({ kind: "error", message: "Couldn't reach the server." }));
  }, [load]);

  if (state.kind === "loading") {
    return (
      <main className="app center">
        <div className="loader">
          <span className="logo spin">B</span>
          <p>Stamping your squares…</p>
        </div>
      </main>
    );
  }
  if (state.kind === "signedOut") return <Landing error={state.error} />;
  if (state.kind === "error") {
    return (
      <main className="app center">
        <div className="loader">
          <p>{state.message}</p>
          <button className="share" onClick={() => { setState({ kind: "loading" }); load(); }}>
            Try again
          </button>
        </div>
      </main>
    );
  }
  return (
    <BingoApp
      data={state.data}
      mode="live"
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load(true).finally(() => setRefreshing(false));
      }}
      onSignOut={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        setState({ kind: "signedOut", error: null });
      }}
    />
  );
}
