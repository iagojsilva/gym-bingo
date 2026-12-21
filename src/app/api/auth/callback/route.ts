import { cookies } from "next/headers";
import { connection } from "next/server";
import { exchangeCode } from "@/lib/hevy.ts";
import { SESSION_COOKIE, STATE_COOKIE, sealSession, sessionCookieOptions } from "@/lib/session.ts";

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const jar = await cookies();
  const expected = jar.get(STATE_COOKIE)?.value;
  jar.delete(STATE_COOKIE);
  const home = (q: string) => Response.redirect(new URL(`/?${q}`, request.url), 303);

  if (url.searchParams.get("error")) return home("error=denied");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || !expected || state !== expected) return home("error=state");

  try {
    const t = await exchangeCode(code);
    if (!t.user_id) return home("error=token");
    const sealed = await sealSession({
      accessToken: t.access_token,
      refreshToken: t.refresh_token,
      expiresAt: Date.now() + t.expires_in * 1000,
      userId: t.user_id,
      username: t.username ?? "lifter",
      profilePic: t.profile_pic ?? null,
    });
    jar.set(SESSION_COOKIE, sealed, sessionCookieOptions);
    return Response.redirect(new URL("/", request.url), 303);
  } catch {
    return home("error=token");
  }
}
