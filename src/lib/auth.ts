import crypto from "node:crypto";
import { cookies, headers } from "next/headers";

const USER_COOKIE = "ws_user_session";
const CLIENT_COOKIE = "ws_client_session";

function getSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    "wedselect-dev-fallback-secret-please-set-auth-secret-in-env"
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export interface UserSessionPayload {
  kind: "USER";
  userId: string;
  email: string;
  name: string;
  role: "PHOTOGRAPHER" | "SUPER_ADMIN";
  exp: number;
}

export interface ClientSessionPayload {
  kind: "CLIENT";
  projectId: string;
  photographerId: string;
  clientId: string;
  gallerySlug: string;
  exp: number;
}

export interface DownloadTokenPayload {
  kind: "MEDIA" | "ZIP";
  resourceId: string; // photoId or downloadJobId
  projectId: string;
  variant?: "original" | "preview" | "thumb";
  exp: number;
}

function signPayload(payload: object): string {
  const json = JSON.stringify(payload);
  const encoded = Buffer.from(json, "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken<T extends { exp: number }>(token: string | undefined): T | null {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as T;
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function createUserToken(
  user: Omit<UserSessionPayload, "kind" | "exp">,
  ttlMs = 7 * 24 * 60 * 60 * 1000
): string {
  return signPayload({
    kind: "USER",
    ...user,
    exp: Date.now() + ttlMs,
  });
}

export function createClientToken(
  client: Omit<ClientSessionPayload, "kind" | "exp">,
  ttlMs = 7 * 24 * 60 * 60 * 1000
): string {
  return signPayload({
    kind: "CLIENT",
    ...client,
    exp: Date.now() + ttlMs,
  });
}

export function createSignedDownloadToken(
  payload: Omit<DownloadTokenPayload, "exp">,
  ttlMs = 15 * 60 * 1000 // 15 minutes default
): string {
  return signPayload({
    ...payload,
    exp: Date.now() + ttlMs,
  });
}

export function verifySignedDownloadToken(
  token: string | null | undefined
): DownloadTokenPayload | null {
  if (!token) return null;
  const parsed = verifyToken<DownloadTokenPayload>(token);
  if (!parsed || (parsed.kind !== "MEDIA" && parsed.kind !== "ZIP")) {
    return null;
  }
  return parsed;
}

export async function setUserSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(USER_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60,
  });
}

export async function clearUserSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(USER_COOKIE);
}

async function getBearerToken(): Promise<string | undefined> {
  try {
    const hdrs = await headers();
    const auth = hdrs.get("authorization") || hdrs.get("Authorization");
    if (auth && auth.startsWith("Bearer ")) {
      return auth.slice(7).trim();
    }
  } catch {
    // Ignore outside request context
  }
  return undefined;
}

export async function getUserSession(): Promise<UserSessionPayload | null> {
  const bearer = await getBearerToken();
  const store = await cookies();
  const token = bearer || store.get(USER_COOKIE)?.value;
  const parsed = verifyToken<UserSessionPayload>(token);
  if (!parsed || parsed.kind !== "USER") return null;
  return parsed;
}

export async function setClientSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(CLIENT_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60,
  });
}

export async function clearClientSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(CLIENT_COOKIE);
}

export async function getClientSession(): Promise<ClientSessionPayload | null> {
  const bearer = await getBearerToken();
  const store = await cookies();
  const token = bearer || store.get(CLIENT_COOKIE)?.value;
  const parsed = verifyToken<ClientSessionPayload>(token);
  if (!parsed || parsed.kind !== "CLIENT") return null;
  return parsed;
}

export function generateSecurePassword(length = 10): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}
