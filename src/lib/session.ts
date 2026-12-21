import "server-only";
import { EncryptJWT, jwtDecrypt } from "jose";

// The Hevy tokens live only in an encrypted, httpOnly cookie. No database needed.

export const SESSION_COOKIE = "gb_session";
export const STATE_COOKIE = "gb_oauth_state";
const SESSION_DAYS = 30;

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
  userId: string;
  username: string;
  profilePic: string | null;
}

let keyPromise: Promise<Uint8Array> | null = null;

function key(): Promise<Uint8Array> {
  if (!keyPromise) {
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret.length < 32) {
      throw new Error("SESSION_SECRET must be set to at least 32 characters.");
    }
    keyPromise = crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(secret))
      .then((buf) => new Uint8Array(buf));
  }
  return keyPromise;
}

export async function sealSession(s: Session): Promise<string> {
  return new EncryptJWT({ s })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .encrypt(await key());
}

export async function openSession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, await key());
    return (payload.s as Session) ?? null;
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_DAYS * 24 * 60 * 60,
};
