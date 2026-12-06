import { NextResponse } from "next/server";
import { COOKIE_NAME, checkPassword, clearFails, makeToken, registerFail, tooManyFails } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (tooManyFails(ip)) return NextResponse.json({ error: "Слишком много попыток. Подождите 15 минут" }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  let ok = false;
  try { ok = checkPassword(String(body.password ?? "")); } catch { ok = false; }
  if (!ok) {
    registerFail(ip);
    return NextResponse.json({ error: "Неверный пароль" }, { status: 401 });
  }
  clearFails(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, makeToken(), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 12 * 3600,
  });
  return res;
}
