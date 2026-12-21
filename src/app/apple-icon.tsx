import { ImageResponse } from "next/og";

// Home Screen icon for iPhone: the same bingo card as icon.svg, without rounded corners (iOS adds them).
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const LIME = new Set([2, 4, 6]);

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexWrap: "wrap",
          alignContent: "center",
          justifyContent: "center",
          gap: 12,
          padding: 24,
          background: "linear-gradient(135deg, #ff4fa3 0%, #8b5cf6 60%, #3b1f7a 100%)",
        }}
      >
        {Array.from({ length: 9 }, (_, i) => (
          <div
            key={i}
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: LIME.has(i) ? "#c6f432" : "rgba(255,255,255,0.38)",
            }}
          />
        ))}
      </div>
    ),
    size,
  );
}
