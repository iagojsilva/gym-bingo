import { cookies } from "next/headers";
import { describe, logEvent } from "@/lib/events.ts";
import { HevyError, loadBingoData, refreshTokens } from "@/lib/hevy.ts";
import { SESSION_COOKIE, openSession, sealSession, sessionCookieOptions } from "@/lib/session.ts";

export async function GET(request: Request) {
  const jar = await cookies();
  let session = await openSession(jar.get(SESSION_COOKIE)?.value);
  if (!session) return Response.json({ error: "signed_out" }, { status: 401 });

  // Access tokens last an hour; refresh tokens work once, so save the new pair right away.
  if (session.expiresAt < Date.now() + 60_000) {
    try {
      const t = await refreshTokens(session.refreshToken);
      session = {
        ...session,
        accessToken: t.access_token,
        refreshToken: t.refresh_token,
        expiresAt: Date.now() + t.expires_in * 1000,
      };
      jar.set(SESSION_COOKIE, await sealSession(session), sessionCookieOptions);
    } catch (e) {
      await logEvent("refresh_error", { detail: describe(e), status: e instanceof HevyError ? e.status : undefined });
      jar.delete(SESSION_COOKIE);
      return Response.json({ error: "signed_out" }, { status: 401 });
    }
  }

  const force = new URL(request.url).searchParams.get("refresh") === "1";
  const started = Date.now();
  try {
    const data = await loadBingoData(session, { force });
    return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    await logEvent("data_error", {
      detail: describe(e),
      status: e instanceof HevyError ? e.status : undefined,
      ms: Date.now() - started,
    });
    if (e instanceof HevyError && e.status === 429) {
      return Response.json({ error: "busy" }, { status: 503 });
    }
    if (e instanceof HevyError && e.status === 401) {
      jar.delete(SESSION_COOKIE);
      return Response.json({ error: "signed_out" }, { status: 401 });
    }
    console.error("data route failed", e instanceof Error ? e.message : e);
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
