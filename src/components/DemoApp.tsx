"use client";

import { useEffect, useState } from "react";
import BingoApp from "./BingoApp.tsx";
import { demoData } from "@/lib/demo.ts";
import type { BingoData } from "@/lib/types.ts";

export default function DemoApp() {
  const [data, setData] = useState<BingoData | null>(null);
  // Built after mount so dates use the visitor's own time zone.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setData(demoData()), []);
  if (!data) return <main className="app center"><p className="muted">Loading demo…</p></main>;
  return <BingoApp data={data} mode="demo" />;
}
