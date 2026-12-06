import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isAdmin()) return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
  try {
    const supa = db();
    const { data, error } = await supa
      .from("attempts")
      .select("id, status, started_at, finished_at, score, total, percent, duration_seconds, level, participants(full_name, job_title)")
      .order("started_at", { ascending: false })
      .limit(5000);
    if (error) throw error;
    const attempts = ((data ?? []) as any[]).map((r) => {
      const p = Array.isArray(r.participants) ? r.participants[0] : r.participants;
      return {
        id: r.id, status: r.status, startedAt: r.started_at, finishedAt: r.finished_at,
        score: r.score, total: r.total, percent: r.percent == null ? null : Number(r.percent),
        durationSeconds: r.duration_seconds, level: r.level,
        fullName: p?.full_name ?? "—", jobTitle: p?.job_title ?? "",
      };
    });
    const { data: s } = await supa.from("admin_settings").select("value").eq("key", "registration_open").maybeSingle();
    return NextResponse.json({ attempts, registrationOpen: s ? s.value !== false : true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Ошибка чтения базы данных" }, { status: 500 });
  }
}
