import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { cleanAnswers, loadAttempt } from "@/lib/attempt";

export const dynamic = "force-dynamic";

// Сохранение ответов по ходу теста. Идемпотентно (upsert).
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const a = await loadAttempt(params.id, req.headers.get("x-attempt-token"));
    if (!a) return NextResponse.json({ error: "Попытка не найдена" }, { status: 404 });
    if (a.status !== "in_progress") return NextResponse.json({ error: "Тест уже завершён" }, { status: 409 });
    const body = await req.json().catch(() => ({}));
    const answers = cleanAnswers(body.answers);
    const rows = Object.entries(answers).map(([question_id, selected_index]) => ({
      attempt_id: a.id, question_id, selected_index, answered_at: new Date().toISOString(),
    }));
    if (rows.length) {
      const { error } = await db().from("answers").upsert(rows, { onConflict: "attempt_id,question_id" });
      if (error) throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 });
  }
}
