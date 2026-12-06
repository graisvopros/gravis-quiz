import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { loadAttempt, publicQuestions } from "@/lib/attempt";

export const dynamic = "force-dynamic";

// Восстановление состояния после обновления страницы.
export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const a = await loadAttempt(params.id, req.headers.get("x-attempt-token"));
    if (!a) return NextResponse.json({ error: "Попытка не найдена" }, { status: 404 });
    const supa = db();
    const { data: p } = await supa.from("participants").select("full_name").eq("id", a.participant_id).single();
    if (a.status === "completed") {
      return NextResponse.json({
        status: "completed",
        result: { fullName: p?.full_name, score: a.score, total: a.total, percent: Number(a.percent), durationSeconds: a.duration_seconds, level: a.level },
      });
    }
    const questions = await publicQuestions(a.test_key);
    const { data: ans } = await supa.from("answers").select("question_id, selected_index").eq("attempt_id", a.id);
    const answers: Record<string, number> = {};
    (ans ?? []).forEach((r) => (answers[r.question_id] = r.selected_index));
    return NextResponse.json({ status: "in_progress", startedAt: a.started_at, questions, answers });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 });
  }
}
