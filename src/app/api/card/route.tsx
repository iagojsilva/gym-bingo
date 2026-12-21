import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { cookies } from "next/headers";
import { BOARD_META, cardLinesFor, isBoardId } from "@/lib/bingo.ts";
import { verdict } from "@/lib/verdict.ts";
import { ghostStatus } from "@/lib/ghost.ts";
import { openSession, SESSION_COOKIE } from "@/lib/session.ts";

// Share card. It receives which squares are filled (a string of 0s and 1s) and the small text under
// each stamped square: an exercise name, a set count or a workout count. No dates or weights.

const W = 1080;
const H = 1350;
const PAD = 60;
const GAP = 14;

// Fonts (licenses in assets/fonts). The app's text is the phone's system font (SF Pro on Apple), which
// can't be bundled; Inter is the closest free match, in the weights the app uses (Latin and Latin
// Extended files, so accented names render too). The BINGO stamps are hand drawn in a thick marker;
// tile labels (1–20, A–Z, 12am, muscles) and the score are Lilita One, chunky and rounded like the tiles.
const TEXT_FONT = "Inter";
const STAMP_FONT = "Permanent Marker";
const NUM_FONT = "Numbers";
type Weight = 400 | 700 | 800 | 900;
type CardFont = { name: string; data: Buffer; weight: Weight; style: "normal" };
let fonts: Promise<CardFont[]> | null = null;
function loadFonts(): Promise<CardFont[]> {
  const font = async (name: string, file: string, weight: Weight = 400): Promise<CardFont> => ({
    name,
    data: await readFile(join(process.cwd(), "assets/fonts", file)),
    weight,
    style: "normal",
  });
  const inter = ([400, 700, 800, 900] as const).flatMap((w) => [
    font(TEXT_FONT, `Inter-latin-${w}.woff`, w),
    font(TEXT_FONT, `Inter-latin-ext-${w}.woff`, w),
  ]);
  fonts ??= Promise.all([
    ...inter,
    font(STAMP_FONT, "PermanentMarker-Regular.ttf"),
    font(NUM_FONT, "LilitaOne-Regular.ttf"),
  ]);
  return fonts;
}

/** Shrink names with one long word (e.g. "Desenvolvimento") so they fit the tile width. */
function nameFont(name: string): number {
  const longest = Math.max(0, ...name.split(/\s+/).map((w) => w.length));
  return longest > 12 ? Math.max(16, Math.floor((22 * 12) / longest)) : 22;
}

/**
 * The signed-in user's Hevy profile picture as a data URL, or null. The address comes from the
 * encrypted session (set from Hevy's token response), never from the request, so a card can't be
 * made to show someone else's picture or to fetch an arbitrary address.
 */
async function profilePicture(): Promise<string | null> {
  const session = await openSession((await cookies()).get(SESSION_COOKIE)?.value);
  const src = session?.profilePic;
  if (!src || !src.startsWith("https://")) return null;
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(3000) });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !/^image\/(jpeg|png|gif)$/.test(type)) return null;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > 2_000_000) return null;
    return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null; // Slow or broken picture: the card goes out without it.
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const b = url.searchParams.get("b");
  const s = url.searchParams.get("s") ?? "";
  // Period name shown on the card, e.g. "This week". Only short plain text is allowed.
  const rawRange = url.searchParams.get("r") ?? "";
  const range = /^[\w\s–,-]{0,30}$/.test(rawRange) ? rawRange : "";
  if (!isBoardId(b)) return new Response("Unknown board", { status: 400 });
  const meta = BOARD_META[b];
  if (s.length !== meta.labels.length || !/^[01]+$/.test(s)) {
    return new Response("Bad board state", { status: 400 });
  }

  // Optional tile text, one per square, "|"-separated.
  const rawNames = url.searchParams.get("n");
  const nameParts = rawNames?.split("|") ?? [];
  const names =
    nameParts.length === meta.labels.length
      ? nameParts.map((n, i) => {
          const clean = s[i] === "1" ? n.replace(/[\u0000-\u001f\u007f<>]/g, "").trim() : "";
          return clean.length > 26 ? `${clean.slice(0, 25).trimEnd()}…` : clean;
        })
      : null;

  // Only real boards ask for the picture (demo cards never show one).
  const pic = url.searchParams.get("me") === "1" ? await profilePicture() : null;

  const filled = [...s].filter((c) => c === "1").length;
  const total = meta.labels.length;
  const inner = W - PAD * 2;
  const size = Math.floor((inner - (names && b === "az" ? 12 : GAP) * (meta.cols - 1)) / meta.cols);
  const cellH = b === "muscles" ? 120 : b === "az" ? (names ? 118 : 108) : size;
  const fontSize = b === "muscles" ? 38 : b === "clock" ? 40 : b === "az" ? 54 : 64;
  // With tile text, the label sits top-left and is a bit smaller.
  const labelSize = { reps: 54, az: 44, muscles: 36, clock: 38 }[b];
  const gap = names && b === "az" ? 12 : GAP;

  // Called lines ("l": line indexes), stamped BINGO. Only lines whose squares are all filled count.
  const allLines = cardLinesFor(b);
  const calledLines = [...new Set((url.searchParams.get("l") ?? "").split(",").map(Number))]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < allLines.length)
    .map((i) => allLines[i])
    .filter((line) => line.every((j) => s[j] === "1"));
  const inCalled = new Set(calledLines.flat());
  const rows = Math.ceil(meta.labels.length / meta.cols);
  const gridH = rows * cellH + (rows - 1) * gap;
  // Every line called on a full board: one big stamp over the grid. Otherwise one stamp counting
  // the lines, in the free end of the last row (A–Z, Muscles) or under the grid (Reps, Clock).
  const fullCard = filled === total && calledLines.length === allLines.length;
  const free = rows * meta.cols - total;
  const lineStamp = !calledLines.length || fullCard
    ? null
    : free > 0
      ? {
          left: (meta.cols - free) * (size + gap),
          top: (rows - 1) * (cellH + gap),
          width: free * size + (free - 1) * gap,
          height: cellH,
          fontSize: free > 1 ? 54 : 46,
        }
      : { left: 0, top: gridH + 34, width: inner, height: 90, fontSize: 58 };
  // A playful one-liner picked from the card itself, e.g. "Q is ghosting you."
  const tagline = verdict(b, s);

  const cardFonts = await loadFonts();

  return new ImageResponse(
    (
      <div
        style={{
          fontFamily: TEXT_FONT,
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          padding: PAD,
          background: "linear-gradient(165deg, #ff4fa3 0%, #8b5cf6 55%, #3b1f7a 100%)",
          color: "#fff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: "#c6f432",
              color: "#2a1450",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 36,
              fontWeight: 900,
            }}
          >
            B
          </div>
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: 2 }}>GYM BINGO</div>
          {range && <div style={{ marginLeft: "auto", fontSize: 30, fontWeight: 700, opacity: 0.9 }}>{range}</div>}
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, marginTop: 34 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {pic && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pic}
                alt=""
                width={72}
                height={72}
                style={{ borderRadius: 36, border: "4px solid #c6f432", objectFit: "cover" }}
              />
            )}
            {/* A little smaller next to the picture, so long titles keep clear of the count. */}
            <div style={{ fontSize: pic ? 66 : 76, fontWeight: 900, lineHeight: 1 }}>{`My ${meta.title}`}</div>
          </div>
          <div style={{ fontFamily: NUM_FONT, fontSize: 76, lineHeight: 1, color: "#c6f432" }}>
            {`${filled}/${total}`}
          </div>
        </div>
        <div style={{ fontSize: 34, fontWeight: 700, fontStyle: "italic", marginTop: 14, color: "#c6f432" }}>{tagline}</div>

        <div style={{ display: "flex", flexWrap: "wrap", gap, marginTop: 40, width: inner, position: "relative" }}>
          {meta.labels.map((label, i) => {
            const done = s[i] === "1";
            return (
              <div
                key={label}
                style={{
                  width: size,
                  height: cellH,
                  borderRadius: 22,
                  display: "flex",
                  flexDirection: names ? "column" : "row",
                  alignItems: names ? "flex-start" : "center",
                  justifyContent: names ? "flex-start" : "center",
                  padding: names ? (b === "az" ? "10px 14px" : "14px 16px") : 0,
                  // Labels (numbers, letters, hours, muscles) in the number font; the small text under them stays in the text font.
                  fontFamily: NUM_FONT,
                  fontSize: names ? labelSize : fontSize,
                  background: done ? "rgba(255,255,255,0.24)" : "rgba(30,8,60,0.22)",
                  border: inCalled.has(i)
                    ? "4px solid #c6f432"
                    : done
                      ? "4px solid rgba(255,255,255,0)"
                      : "4px dashed #c6f432",
                  color: done ? "#fff" : "#c6f432",
                  position: "relative",
                }}
              >
                <div style={{ display: "flex", position: "relative", lineHeight: 1 }}>{label}</div>
                {!done && (
                  // Empty squares are ghosts, as in the app.
                  <div style={{ display: "flex", position: "absolute", ...(b === "clock" ? { top: 5, right: 7, fontSize: 20 } : { top: 8, right: 12, fontSize: b === "az" ? 24 : 28 }) }}>
                    👻
                  </div>
                )}
                {names && (
                  <div
                    style={{
                      display: "flex",
                      width: size - 40,
                      marginTop: b === "az" ? 6 : 10,
                      // A–Z has 7 rows, so its names stay on one line and end in "…".
                      ...(b === "az"
                        ? { fontSize: 20, whiteSpace: "nowrap", textOverflow: "ellipsis" }
                        : { fontSize: nameFont(done ? names[i] : ghostStatus(b, label)), wordBreak: "break-word" }),
                      fontFamily: TEXT_FONT,
                      fontWeight: 700,
                      lineHeight: 1.2,
                      maxHeight: 54,
                      overflow: "hidden",
                      opacity: done ? 0.88 : 1,
                    }}
                  >
                    {done ? names[i] : ghostStatus(b, label)}
                  </div>
                )}
              </div>
            );
          })}
          {lineStamp && (
            <div
              style={{
                position: "absolute",
                left: lineStamp.left,
                top: lineStamp.top,
                width: lineStamp.width,
                height: lineStamp.height,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  display: "flex",
                  padding: lineStamp.fontSize < 50 ? "2px 18px" : "2px 28px",
                  fontFamily: STAMP_FONT,
                  fontSize: lineStamp.fontSize,
                  letterSpacing: 2,
                  color: "#2a1450",
                  background: "#c6f432",
                  borderRadius: 18,
                  transform: "rotate(-4deg)",
                  boxShadow: "0 8px 24px rgba(30,8,60,0.45)",
                }}
              >
                {calledLines.length > 1 ? `BINGO ×${calledLines.length}` : "BINGO!"}
              </div>
            </div>
          )}
          {fullCard && (
              // A full card gets a big tilted stamp, drawn over the squares.
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: inner,
                  height: gridH,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    padding: "0px 44px",
                    fontFamily: STAMP_FONT,
                    fontSize: 140,
                    letterSpacing: 4,
                    color: "#c6f432",
                    background: "rgba(42,20,80,0.55)",
                    border: "8px solid #c6f432",
                    borderRadius: 28,
                    transform: "rotate(-12deg)",
                  }}
                >
                  BINGO!
                </div>
              </div>
          )}
        </div>

        <div
          style={{
            marginTop: "auto",
            display: "flex",
            justifyContent: "space-between",
            fontSize: 26,
            opacity: 0.85,
          }}
        >
          <div style={{ display: "flex" }}>Built from my Hevy workouts</div>
          <div style={{ display: "flex" }}>Gym Bingo</div>
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: cardFonts,
      // A card with a face on it is personal: browsers may keep it, shared caches (the CDN) may not.
      headers: { "Cache-Control": `${pic ? "private" : "public"}, max-age=86400, immutable` },
    },
  );
}
