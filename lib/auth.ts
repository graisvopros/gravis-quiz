import crypto from "crypto";
import { cookies } from "next/headers";

export const COOKIE_NAME = "gq_admin";
const TTL_MS = 12 * 3600 * 1000;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET не задан или слишком короткий");
  return s;
}
function sign(v: string) {
  return crypto.createHmac("sha256", secret()).update(v).digest("hex");
}

export function makeToken(): string {
  const v = String(Date.now() + TTL_MS);
  return `${v}.${sign(v)}`;
}

export function isAdmin(): boolean {
  try {
    const c = cookies().get(COOKIE_NAME)?.value;
    if (!c) return false;
    const [v, s] = c.split(".");
    if (!v || !s) return false;
    const e = sign(v);
    if (s.length !== e.length) return false;
    if (!crypto.timingSafeEqual(Buffer.from(s), Buffer.from(e))) return false;
    return Number(v) > Date.now();
  } catch {
    return false;
  }
}

export function checkPassword(p: string): boolean {
  const real = process.env.ADMIN_PASSWORD;
  if (!real || real.length < 8) return false;
  const a = crypto.createHash("sha256").update(p).digest();
  const b = crypto.createHash("sha256").update(real).digest();
  return crypto.timingSafeEqual(a, b);
}

// Простейшее ограничение перебора пароля (в памяти инстанса).
const fails = new Map<string, { n: number; until: number }>();
export function tooManyFails(ip: string): boolean {
  const f = fails.get(ip);
  return !!f && f.n >= 5 && f.until > Date.now();
}
export function registerFail(ip: string) {
  const f = fails.get(ip);
  const n = (f && f.until > Date.now() ? f.n : 0) + 1;
  fails.set(ip, { n, until: Date.now() + 15 * 60 * 1000 });
}
export function clearFails(ip: string) {
  fails.delete(ip);
}
