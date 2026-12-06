import { db } from "@/lib/supabase";

// Проверка токена попытки: id + секретный access_token (знает только сам участник).
export async function loadAttempt(id: string, token: string | null) {
  if (!token || !/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(token)) return null;
  const { data } = await db()
    .from("attempts")
    .select("id, participant_id, status, started_at, finished_at, score, total, percent, duration_seconds, level, test_key")
    .eq("id", id)
    .eq("access_token", token)
    .maybeSingle();
  return data;
}

export async function publicQuestions(testKey: string) {
  // correct_index намеренно НЕ выбирается
  const { data, error } = await db()
    .from("questions")
    .select("id, sort_order, category, text, options")
    .eq("test_key", testKey)
    .eq("active", true)
    .order("sort_order");
  if (error) throw error;
  return data ?? [];
}

export function cleanAnswers(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (/^[0-9a-f-]{36}$/i.test(k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3) out[k] = v as number;
    }
  }
  return out;
}
