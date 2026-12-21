import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Tile labels (1–20, A–Z, 12am, muscles) and the score: Lilita One (OFL, see assets/fonts), also on share cards.
const numbers = localFont({
  src: "../../assets/fonts/LilitaOne-Regular.ttf",
  variable: "--font-num",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Gym Bingo · your Hevy training as a bingo card",
  description:
    "Connect Hevy and turn your workout history into bingo boards: every rep count, every letter, every muscle, every hour.",
};

export const viewport: Viewport = {
  themeColor: "#ff4fa3",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={numbers.variable}>
      <body>{children}</body>
    </html>
  );
}
