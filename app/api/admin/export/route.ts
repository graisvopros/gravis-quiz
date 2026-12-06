import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function cell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // защита от CSV-инъекций в Excel
  return `"${s.replace(/"/g, '""')}"`;
}
const fmt = (d: string | null) => (d ? new Date(d).toLocaleString("ru-RU", { timeZone: "Asia/Bishkek" }) : "");

export async function GET() {
  if (!isAdmin()) return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
  try {
    const supa = db();
    const { data: attempts, error } = await supa
      .from("attempts")
      .select("id, status, started_at, finished_at, score, total, percent, duration_seconds, level, participants(full_name, job_title)")
      .order("started_at", { ascending: false }).limit(5000);
    if (error) throw error;
    const { data: qs } = await supa.from("questions").select("id, sort_order").eq("test_key", "main").order("sort_order");
    const answers: { attempt_id: string; question_id: string; is_correct: boolean | null; selected_index: number }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error: e2 } = await supa.from("answers").select("attempt_id, question_id, is_correct, selected_index").range(from, from + 999);
      if (e2) throw e2;
      answers.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    const map = new Map<string, boolean | null>();
    answers.forEach((a) => map.set(a.attempt_id + a.question_id, a.is_correct));
    const head = ["Имя", "Должность", "Статус", "Баллы", "Из", "Процент", "Время (сек)", "Уровень", "Начало", "Завершение", ...(qs ?? []).map((q) => `В${q.sort_order}`)];
    const lines = [head.map(cell).join(";")];
    ((attempts ?? []) as any[]).forEach((a) => {
      const p = Array.isArray(a.participants) ? a.participants[0] : a.participants;
      const qcols = (qs ?? []).map((q) => {
        const v = map.get(a.id + q.id);
        return v === true ? "верно" : v === false ? "неверно" : "";
      });
      lines.push([
        p?.full_name, p?.job_title, a.status === "completed" ? "завершён" : "не завершён", a.score, a.total, a.percent,
        a.duration_seconds, a.level, fmt(a.started_at), fmt(a.finished_at), ...qcols,
      ].map(cell).join(";"));
    });
    const csv = "\uFEFF" + lines.join("\r\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="gravis-quiz-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Ошибка экспорта" }, { status: 500 });
  }
}
