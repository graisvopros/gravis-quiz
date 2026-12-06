import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { publicQuestions } from "@/lib/attempt";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const fullName = String(body.fullName ?? "").trim().replace(/\s+/g, " ");
    const jobTitle = String(body.jobTitle ?? "").trim().slice(0, 120);
    const clientRequestId = String(body.clientRequestId ?? "");
    if (fullName.length < 2 || fullName.length > 120) {
      return NextResponse.json({ error: "Введите имя и фамилию" }, { status: 400 });
    }
    if (!UUID.test(clientRequestId)) {
      return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
    }
    const supa = db();

    // Повторный запрос с тем же clientRequestId возвращает ту же попытку (защита от дублей).
    const { data: existing } = await supa
      .from("attempts")
      .select("id, access_token, status, started_at, test_key")
      .eq("client_request_id", clientRequestId)
      .maybeSingle();
    if (existing) {
      const questions = await publicQuestions(existing.test_key);
      return NextResponse.json({ attemptId: existing.id, token: existing.access_token, startedAt: existing.started_at, status: existing.status, questions });
    }

    const { data: setting } = await supa.from("admin_settings").select("value").eq("key", "registration_open").maybeSingle();
    if (setting && setting.value === false) {
      return NextResponse.json({ error: "Приём новых тестов сейчас закрыт" }, { status: 403 });
    }

    const questions = await publicQuestions("main");
    if (questions.length === 0) return NextResponse.json({ error: "Вопросы ещё не загружены" }, { status: 500 });

    const { data: p, error: pe } = await supa.from("participants").insert({ full_name: fullName, job_title: jobTitle || null }).select("id").single();
    if (pe || !p) throw pe;
    const { data: a, error: ae } = await supa
      .from("attempts")
      .insert({ participant_id: p.id, client_request_id: clientRequestId, test_key: "main", total: questions.length })
      .select("id, access_token, started_at")
      .single();
    if (ae || !a) throw ae;
    return NextResponse.json({ attemptId: a.id, token: a.access_token, startedAt: a.started_at, status: "in_progress", questions });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Ошибка сервера. Попробуйте ещё раз" }, { status: 500 });
  }
}
