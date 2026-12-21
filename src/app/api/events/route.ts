import { logEvent } from "@/lib/events.ts";

// The app reports each share here (sharing happens in the browser). Only a fixed set of values is
// accepted, so an entry can never carry free text, names or ids. Shares go to their own list.

const BOARDS = ["reps", "az", "muscles", "clock"];
const OUTCOMES = ["shared", "linked", "dismissed", "retry", "downloaded", "failed"];
const VIA = ["button", "invite"];

export async function POST(request: Request) {
  // Same-site requests only (browsers always send Origin on a POST from a page).
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) return new Response(null, { status: 403 });

  const raw = await request.text();
  if (raw.length > 300) return new Response(null, { status: 413 });
  let body: { kind?: unknown; board?: unknown; outcome?: unknown; via?: unknown; demo?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const { kind, board, outcome, via, demo } = body;
  if (
    kind !== "share" ||
    !BOARDS.includes(String(board)) ||
    !OUTCOMES.includes(String(outcome)) ||
    !VIA.includes(String(via)) ||
    typeof demo !== "boolean"
  ) {
    return new Response(null, { status: 400 });
  }

  await logEvent("share", { detail: `${board} · ${outcome} · ${via}${demo ? " · demo" : ""}` });
  return new Response(null, { status: 204 });
}
