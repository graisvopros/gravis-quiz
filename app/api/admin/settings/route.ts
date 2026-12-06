import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.registrationOpen !== "boolean") return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  const { error } = await db().from("admin_settings").upsert({ key: "registration_open", value: body.registrationOpen, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: "Не удалось сохранить" }, { status: 500 });
  return NextResponse.json({ ok: true, registrationOpen: body.registrationOpen });
}
