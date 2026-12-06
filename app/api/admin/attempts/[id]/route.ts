import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  if (!isAdmin()) return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
  try {
    const supa = db();
    const { data: a } = await supa
      .from("attempts")
      .select("id, status, started_at, finished_at, score, total, percent, duration_seconds, level, test_key, participants(full_name, job_title)")
      .eq("id", params.id).maybeSingle();
    if (!a) return NextResponse.json({ error: "Не найдено" }, { status: 404 });
    const { data: qs } = await supa
      .from("questions").select("id, sort_order, category, text, options, correct_index").eq("test_key", (a as any).test_key).order("sort_order");
    const { data: ans } = await supa.from("answers").select("question_id, selected_index, is_correct").eq("attempt_id", params.id);
    const byQ: Record<string, { selected: number; isCorrect: boolean | null }> = {};
    (ans ?? []).forEach((r) => (byQ[r.question_id] = { selected: r.selected_index, isCorrect: r.is_correct }));
    const completed = (a as any).status === "completed";
    const items = (qs ?? []).map((q) => {
      const r = byQ[q.id];
      const isCorrect = r ? (completed ? r.selected === q.correct_index : null) : null;
      return {
        id: q.id, order: q.sort_order, category: q.category, text: q.text, options: q.options as string[],
        correctIndex: q.correct_index, selectedIndex: r ? r.selected : null, isCorrect,
        points: isCorrect === true ? 1 : 0,
      };
    });
    const p: any = Array.isArray((a as any).participants) ? (a as any).participants[0] : (a as any).participants;
    const x: any = a;
    return NextResponse.json({
      attempt: {
        id: x.id, status: x.status, startedAt: x.started_at, finishedAt: x.finished_at, score: x.score, total: x.total,
        percent: x.percent == null ? null : Number(x.percent), durationSeconds: x.duration_seconds, level: x.level,
        fullName: p?.full_name ?? "—", jobTitle: p?.job_title ?? "",
      },
      items,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  if (!isAdmin()) return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
  try {
    const supa = db();
    const { data: a } = await supa.from("attempts").select("participant_id").eq("id", params.id).maybeSingle();
    if (!a) return NextResponse.json({ error: "Не найдено" }, { status: 404 });
    // Удаление участника каскадно удаляет его попытку и ответы
    const { error } = await supa.from("participants").delete().eq("id", a.participant_id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 });
  }
}
