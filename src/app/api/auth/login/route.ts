import { cookies } from "next/headers";
import { connection } from "next/server";
import { authorizeUrl, oauthConfig } from "@/lib/hevy.ts";
import { STATE_COOKIE } from "@/lib/session.ts";

export async function GET(request: Request) {
  // Always run per request: reads env and sets a fresh state cookie, never a prerendered copy.
  await connection();
  const cfg = oauthConfig();
  if (!cfg) {
    return Response.redirect(new URL("/?error=not_configured", request.url), 303);
  }
  const state = crypto.randomUUID();
  (await cookies()).set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60,
  });
  return Response.redirect(authorizeUrl(cfg.clientId, cfg.redirectUri, state), 303);
}
