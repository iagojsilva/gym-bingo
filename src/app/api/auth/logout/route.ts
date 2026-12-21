import { cookies } from "next/headers";
import { forgetUser } from "@/lib/hevy.ts";
import { SESSION_COOKIE, openSession } from "@/lib/session.ts";

// Signing out also deletes the cached summaries we kept for this user.
export async function POST() {
  const jar = await cookies();
  const session = await openSession(jar.get(SESSION_COOKIE)?.value);
  if (session) await forgetUser(session.userId);
  jar.delete(SESSION_COOKIE);
  return Response.json({ ok: true });
}
