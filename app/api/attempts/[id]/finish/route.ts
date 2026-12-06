import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { cleanAnswers, loadAttempt } from "@/lib/attempt";
import { levelFor } from "@/lib/scoring";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const a = await loadAttempt(params.id, req.headers.get("x-attempt-token"));
    if (!a) return NextResponse.json({ error: "Попытка не найдена" }, { status: 404 });
    const supa = db();
    const { data: p } = await supa.from("participants").select("full_name").eq("id", a.participant_id).single();
    const fullName = p?.full_name ?? "";

    // Уже завершена: просто возвращаем сохранённый результат (повторная отправка ничего не меняет).
    if (a.status === "completed") {
      return NextResponse.json({ result: { fullName, score: a.score, total: a.total, percent: Number(a.percent), durationSeconds: a.duration_seconds, level: a.level } });
    }

    const body = await req.json().catch(() => ({}));
    const sent = cleanAnswers(body.answers);

    const { data: qs, error: qe } = await supa
      .from("questions").select("id, correct_index").eq("test_key", a.test_key).eq("active", true);
    if (qe || !qs) throw qe;

    // Ответы, ранее сохранённые на сервере + присланные сейчас
    const { data: saved } = await supa.from("answers").select("question_id, selected_index").eq("attempt_id", a.id);
    const merged: Record<string, number> = {};
    (saved ?? []).forEach((r) => (merged[r.question_id] = r.selected_index));
    Object.assign(merged, sent);

    const missing = qs.filter((q) => merged[q.id] === undefined).length;
    if (missing > 0) return NextResponse.json({ error: `Не на все вопросы дан ответ (осталось: ${missing})` }, { status: 400 });

    const rows = qs.map((q) => ({
      attempt_id: a.id, question_id: q.id, selected_index: merged[q.id],
      correct_index: q.correct_index, is_correct: merged[q.id] === q.correct_index,
    }));
    const { error: ue } = await supa.from("answers").upsert(rows, { onConflict: "attempt_id,question_id" });
    if (ue) throw ue;

    const score = rows.filter((r) => r.is_correct).length;
    const total = qs.length;
    const percent = Math.round((score / total) * 10000) / 100;
    const finished = new Date();
    const duration = Math.max(0, Math.round((finished.getTime() - new Date(a.started_at).getTime()) / 1000));
    const level = levelFor(percent);

    // Атомарная защита: обновится только если попытка ещё in_progress.
    const { data: upd, error: ae } = await supa
      .from("attempts")
      .update({ status: "completed", finished_at: finished.toISOString(), score, total, percent, duration_seconds: duration, level })
      .eq("id", a.id).eq("status", "in_progress").select("id");
    if (ae) throw ae;
    if (!upd || upd.length === 0) {
      const again = await loadAttempt(a.id, req.headers.get("x-attempt-token"));
      return NextResponse.json({ result: { fullName, score: again?.score, total: again?.total, percent: Number(again?.percent), durationSeconds: again?.duration_seconds, level: again?.level } });
    }
    return NextResponse.json({ result: { fullName, score, total, percent, durationSeconds: duration, level } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Ошибка сервера. Ответы сохранены, попробуйте завершить ещё раз" }, { status: 500 });
  }
}
