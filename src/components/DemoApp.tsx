"use client";

import { useEffect, useState } from "react";
import BingoApp from "./BingoApp.tsx";
import { demoData, demoNow } from "@/lib/demo.ts";
import type { BingoData } from "@/lib/types.ts";

export default function DemoApp() {
  const [data, setData] = useState<{ data: BingoData; now: Date } | null>(null);
  // Built after mount so dates use the visitor's own time zone.
  useEffect(() => {
    const now = demoNow();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData({ data: demoData(now), now });
  }, []);
  if (!data) return <main className="app center"><p className="muted">Loading demo…</p></main>;
  return <BingoApp data={data.data} now={data.now} mode="demo" />;
}
