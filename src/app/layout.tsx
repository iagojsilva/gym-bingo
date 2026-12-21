import type { Metadata, Viewport } from "next";
import "./globals.css";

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
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
