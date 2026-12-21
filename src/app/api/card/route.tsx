import { ImageResponse } from "next/og";
import { BOARD_META, isBoardId } from "@/lib/bingo.ts";

// Share card. It only receives which squares are filled (a string of 0s and 1s),
// never workout data, so the image can't leak anything beyond the board itself.

const W = 1080;
const H = 1350;
const PAD = 60;
const GAP = 14;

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

  const filled = [...s].filter((c) => c === "1").length;
  const total = meta.labels.length;
  const missing = meta.labels.filter((_, i) => s[i] === "0");
  const inner = W - PAD * 2;
  const size = Math.floor((inner - GAP * (meta.cols - 1)) / meta.cols);
  const cellH = b === "muscles" ? 120 : b === "az" ? 108 : size;
  const fontSize = b === "muscles" ? 30 : b === "clock" ? 40 : b === "az" ? 54 : 64;
  const tagline =
    filled === total
      ? "FULL CARD. BINGO."
      : missing.length <= 6
        ? `Still missing: ${missing.join(", ")}`
        : `${missing.length} squares to go`;

  return new ImageResponse(
    (
      <div
        style={{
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
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 34 }}>
          <div style={{ fontSize: 76, fontWeight: 900, lineHeight: 1 }}>{`My ${meta.title}`}</div>
          <div style={{ fontSize: 76, fontWeight: 900, lineHeight: 1, color: "#c6f432" }}>
            {`${filled}/${total}`}
          </div>
        </div>
        <div style={{ fontSize: 32, marginTop: 14, opacity: 0.92 }}>{range ? `${range} · ${tagline}` : tagline}</div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: GAP, marginTop: 40, width: inner }}>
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
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize,
                  fontWeight: 900,
                  background: done ? "rgba(255,255,255,0.24)" : "rgba(30,8,60,0.22)",
                  border: done ? "4px solid rgba(255,255,255,0)" : "4px dashed #c6f432",
                  color: done ? "#fff" : "#c6f432",
                  position: "relative",
                }}
              >
                <div style={{ display: "flex", position: "relative" }}>{label}</div>
              </div>
            );
          })}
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
      headers: { "Cache-Control": "public, max-age=86400, immutable" },
    },
  );
}
