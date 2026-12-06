import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Полный сброс результатов: удаляет всех участников, попытки и ответы. Вопросы остаются.
export async function POST(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (body.confirm !== "СБРОСИТЬ") return NextResponse.json({ error: "Нужно подтверждение" }, { status: 400 });
  const { error } = await db().from("participants").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  if (error) return NextResponse.json({ error: "Не удалось сбросить" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
