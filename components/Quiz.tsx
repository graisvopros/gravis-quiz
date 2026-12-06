"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Logo from "@/components/Logo";
import { formatDuration } from "@/lib/scoring";

type Q = { id: string; sort_order: number; category: string; text: string; options: string[] };
type Result = { fullName: string; score: number; total: number; percent: number; durationSeconds: number; level: string };
type Saved = {
  clientRequestId: string;
  attemptId?: string;
  token?: string;
  fullName?: string;
  questions?: Q[];
  answers: Record<string, number>;
  idx: number;
  result?: Result;
};

const LS = "gravis_quiz_v1";
const LETTERS = ["А", "Б", "В", "Г"];

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 3) | 8).toString(16);
  });
}
function load(): Saved | null {
  try { const s = localStorage.getItem(LS); return s ? (JSON.parse(s) as Saved) : null; } catch { return null; }
}
function persist(s: Saved | null) {
  try { if (s) localStorage.setItem(LS, JSON.stringify(s)); else localStorage.removeItem(LS); } catch { /* ignore */ }
}

export default function Quiz() {
  const [stage, setStage] = useState<"loading" | "intro" | "quiz" | "result">("loading");
  const [st, setSt] = useState<Saved | null>(null);
  const [name, setName] = useState("");
  const [job, setJob] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [offline, setOffline] = useState(false);
  const finishing = useRef(false);
  const stRef = useRef<Saved | null>(null);
  stRef.current = st;

  const update = useCallback((s: Saved | null) => { stRef.current = s; setSt(s); persist(s); }, []);

  // Восстановление после обновления страницы
  useEffect(() => {
    (async () => {
      const s = load();
      if (!s || !s.attemptId || !s.token) { setStage("intro"); return; }
      if (s.result) { setSt(s); setStage("result"); return; }
      try {
        const r = await fetch(`/api/attempts/${s.attemptId}`, { headers: { "x-attempt-token": s.token } });
        if (r.status === 404) { persist(null); setStage("intro"); return; }
        const d = await r.json();
        if (d.status === "completed") {
          const ns: Saved = { ...s, result: d.result };
          update(ns); setStage("result"); return;
        }
        const merged = { ...d.answers, ...s.answers };
        const ns: Saved = { ...s, questions: d.questions, answers: merged };
        update(ns); setStage("quiz");
        // догружаем на сервер то, что было сохранено только локально
        fetch(`/api/attempts/${s.attemptId}/answers`, { method: "PUT", headers: { "Content-Type": "application/json", "x-attempt-token": s.token }, body: JSON.stringify({ answers: merged }) }).catch(() => {});
      } catch {
        if (s.questions) { setSt(s); setStage("quiz"); setOffline(true); } else setStage("intro");
      }
    })();
  }, [update]);

  const start = async () => {
    setErr("");
    const fullName = name.trim().replace(/\s+/g, " ");
    if (fullName.length < 2 || !fullName.includes(" ")) { setErr("Введите имя и фамилию полностью"); return; }
    setBusy(true);
    try {
      const prev = load();
      const clientRequestId = prev?.clientRequestId ?? newId();
      const r = await fetch("/api/attempts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fullName, jobTitle: job.trim(), clientRequestId }) });
      const d = await r.json();
      if (!r.ok) { setErr(d.error || "Не удалось начать тест"); setBusy(false); return; }
      const ns: Saved = { clientRequestId, attemptId: d.attemptId, token: d.token, fullName, questions: d.questions, answers: {}, idx: 0 };
      update(ns); setStage("quiz");
    } catch {
      setErr("Нет соединения с интернетом. Проверьте сеть и повторите");
    }
    setBusy(false);
  };

  const sync = useCallback(async (answers: Record<string, number>) => {
    const s = stRef.current;
    if (!s?.attemptId || !s.token) return;
    try {
      const r = await fetch(`/api/attempts/${s.attemptId}/answers`, { method: "PUT", headers: { "Content-Type": "application/json", "x-attempt-token": s.token }, body: JSON.stringify({ answers }) });
      setOffline(!r.ok && r.status >= 500);
    } catch { setOffline(true); }
  }, []);

  const choose = (qid: string, i: number) => {
    const s = stRef.current; if (!s) return;
    const answers = { ...s.answers, [qid]: i };
    update({ ...s, answers });
    sync({ [qid]: i });
  };
  const go = (idx: number) => { const s = stRef.current; if (s) update({ ...s, idx }); };

  const finish = useCallback(async () => {
    const s = stRef.current;
    if (!s?.attemptId || !s.token || finishing.current) return;
    finishing.current = true; setBusy(true); setErr("");
    try {
      const r = await fetch(`/api/attempts/${s.attemptId}/finish`, { method: "POST", headers: { "Content-Type": "application/json", "x-attempt-token": s.token }, body: JSON.stringify({ answers: s.answers }) });
      const d = await r.json();
      if (!r.ok) { setErr(d.error || "Не удалось завершить тест"); }
      else { update({ ...s, result: d.result }); setConfirm(false); setStage("result"); }
    } catch {
      setErr("Нет соединения. Ответы сохранены на вашем устройстве, нажмите «Завершить тест» ещё раз, когда появится интернет.");
    }
    finishing.current = false; setBusy(false);
  }, [update]);

  useEffect(() => {
    const on = () => { setOffline(false); const s = stRef.current; if (s && !s.result && s.attemptId) sync(s.answers); };
    const off = () => setOffline(true);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, [sync]);

  /* ---------- Экраны ---------- */

  if (stage === "loading") return <div className="min-h-screen grid place-items-center text-slate2 text-sm">Загрузка…</div>;

  if (stage === "intro") {
    return (
      <main className="min-h-screen bg-ink text-paper flex flex-col">
        <header className="px-6 sm:px-12 py-6"><Logo light /></header>
        <section className="flex-1 grid lg:grid-cols-[1.15fr_1fr] gap-10 lg:gap-20 px-6 sm:px-12 pb-12 items-center max-w-7xl w-full mx-auto">
          <div className="anim-rise">
            <p className="text-stone/70 text-sm tracking-wide mb-6">Знания. Профессионализм. Результат.</p>
            <h1 className="font-serif text-[44px] leading-[1.02] sm:text-7xl lg:text-[88px] font-semibold">
              Насколько хорошо ты знаешь свою работу?
            </h1>
            <p className="mt-7 text-lg text-stone/85 max-w-xl leading-relaxed">
              Проверь свои знания, продемонстрируй профессионализм и узнай свой результат.
            </p>
            <dl className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/15 border border-white/15 max-w-2xl">
              {[["20", "вопросов"], ["10–15", "минут"], ["1", "верный ответ"], ["Личный", "результат"]].map(([a, b]) => (
                <div key={b} className="bg-ink p-4">
                  <dt className="font-serif text-3xl font-semibold">{a}</dt>
                  <dd className="text-xs text-stone/70 mt-1">{b}</dd>
                </div>
              ))}
            </dl>
          </div>
          <form className="bg-paper text-ink p-7 sm:p-9 anim-rise" style={{ animationDelay: ".12s" }} onSubmit={(e) => { e.preventDefault(); start(); }}>
            <h2 className="font-serif text-3xl font-semibold">Перед началом</h2>
            <label className="block mt-6 text-sm font-medium" htmlFor="n">Имя и фамилия</label>
            <input id="n" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" placeholder="Например, Айбек Сыдыков"
              className="mt-2 w-full border border-stone bg-white px-4 py-3.5 text-base outline-none focus:border-ink" />
            <label className="block mt-5 text-sm font-medium" htmlFor="j">Должность <span className="text-slate2 font-normal">(необязательно)</span></label>
            <input id="j" value={job} onChange={(e) => setJob(e.target.value)} maxLength={120}
              className="mt-2 w-full border border-stone bg-white px-4 py-3.5 text-base outline-none focus:border-ink" />
            {err && <p role="alert" className="mt-4 text-sm text-bad">{err}</p>}
            <button type="submit" disabled={busy} className="mt-7 w-full bg-ink text-paper py-4 text-sm font-semibold tracking-[0.18em] hover:bg-graphite transition disabled:opacity-60">
              {busy ? "ЗАГРУЗКА…" : "НАЧАТЬ ТЕСТ"}
            </button>
            <p className="mt-4 text-xs text-slate2 leading-relaxed">Регистрация не нужна. Ответы сохраняются автоматически. Правильные ответы по ходу теста не показываются.</p>
          </form>
        </section>
      </main>
    );
  }

  if (stage === "result" && st?.result) {
    const r = st.result;
    const errors = r.total - r.score;
    return (
      <main className="min-h-screen bg-ink text-paper flex flex-col">
        <header className="px-6 sm:px-12 py-6"><Logo light /></header>
        <section className="flex-1 flex items-center px-6 sm:px-12 pb-14 max-w-5xl w-full mx-auto">
          <div className="w-full anim-rise">
            <h1 className="font-serif text-5xl sm:text-7xl font-semibold">Тест завершён!</h1>
            <p className="mt-4 text-xl text-stone/85">{r.fullName}</p>
            <div className="mt-10 flex flex-wrap items-end gap-x-10 gap-y-4">
              <div className="font-serif font-semibold leading-none anim-pop" style={{ fontSize: "clamp(96px, 22vw, 200px)", animationDelay: ".25s" }}>
                {r.score}<span className="text-stone/40">/{r.total}</span>
              </div>
              <div className="pb-3 anim-fade" style={{ animationDelay: ".5s" }}>
                <div className="font-serif text-5xl font-semibold">{Math.round(r.percent)}%</div>
                <div className="text-stone/70 text-sm mt-1">правильных ответов</div>
              </div>
            </div>
            <p className="mt-6 font-serif text-3xl max-w-2xl anim-fade" style={{ animationDelay: ".7s" }}>{r.level}</p>
            <dl className="mt-10 grid grid-cols-2 gap-px bg-white/15 border border-white/15 max-w-md anim-fade" style={{ animationDelay: ".9s" }}>
              <div className="bg-ink p-4"><dt className="text-xs text-stone/70">Ошибок</dt><dd className="font-serif text-3xl font-semibold mt-1">{errors}</dd></div>
              <div className="bg-ink p-4"><dt className="text-xs text-stone/70">Время</dt><dd className="font-serif text-3xl font-semibold mt-1">{formatDuration(r.durationSeconds)}</dd></div>
            </dl>
            <p className="mt-8 text-sm text-stone/60 max-w-lg">Результат виден только вам. Разбор правильных ответов администратор откроет отдельно.</p>
          </div>
        </section>
      </main>
    );
  }

  // quiz
  const qs = st?.questions ?? [];
  const idx = Math.min(st?.idx ?? 0, Math.max(qs.length - 1, 0));
  const q = qs[idx];
  if (!st || !q) return <div className="min-h-screen grid place-items-center text-slate2 text-sm">Нет вопросов</div>;
  const chosen = st.answers[q.id];
  const answered = Object.keys(st.answers).filter((k) => qs.some((x) => x.id === k)).length;
  const last = idx === qs.length - 1;

  return (
    <main className="min-h-screen flex flex-col bg-paper">
      <header className="border-b border-stone bg-paper sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 py-4 flex items-center justify-between">
          <Logo />
          <div className="text-sm font-semibold tracking-[0.12em] tabnum">ВОПРОС {idx + 1} ИЗ {qs.length}</div>
        </div>
        <div className="h-1 bg-sand" role="progressbar" aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={idx + 1}>
          <div className="h-full bg-ink transition-[width] duration-500 ease-out" style={{ width: `${((idx + 1) / qs.length) * 100}%` }} />
        </div>
      </header>

      {offline && <div className="bg-sand text-sm text-center py-2 px-4" role="status">Нет соединения. Ответы сохраняются на устройстве и отправятся автоматически.</div>}

      <section key={q.id} className="flex-1 max-w-3xl w-full mx-auto px-5 sm:px-8 py-8 sm:py-12 anim-rise">
        <p className="text-sm text-slate2">{q.category}</p>
        <h1 className="font-serif text-3xl sm:text-[40px] leading-[1.15] font-semibold mt-3">{q.text}</h1>
        <div className="mt-8 grid gap-3" role="radiogroup" aria-label="Варианты ответа">
          {q.options.map((o, i) => {
            const on = chosen === i;
            return (
              <button key={i} role="radio" aria-checked={on} onClick={() => choose(q.id, i)}
                className={`text-left flex gap-4 items-start p-4 sm:p-5 border transition ${on ? "bg-ink text-paper border-ink" : "bg-white border-stone hover:border-ink"}`}>
                <span className={`font-serif text-xl w-8 shrink-0 ${on ? "text-stone" : "text-slate2"}`}>{LETTERS[i]}</span>
                <span className="text-[15px] sm:text-base leading-relaxed">{o}</span>
              </button>
            );
          })}
        </div>
        {err && <p role="alert" className="mt-5 text-sm text-bad">{err}</p>}
        <div className="mt-8 flex items-center justify-between gap-3">
          <button onClick={() => go(idx - 1)} disabled={idx === 0} className="px-5 py-3.5 text-sm font-semibold tracking-[0.14em] border border-stone bg-white disabled:opacity-30">НАЗАД</button>
          {chosen !== undefined && (last ? (
            <button onClick={() => setConfirm(true)} className="anim-pop px-7 py-3.5 text-sm font-semibold tracking-[0.14em] bg-ink text-paper hover:bg-graphite">ЗАВЕРШИТЬ ТЕСТ</button>
          ) : (
            <button onClick={() => go(idx + 1)} className="anim-pop px-7 py-3.5 text-sm font-semibold tracking-[0.14em] bg-ink text-paper hover:bg-graphite">ДАЛЕЕ</button>
          ))}
        </div>
      </section>

      {confirm && (
        <div className="fixed inset-0 bg-ink/70 grid place-items-center p-5 z-20 anim-fade" role="dialog" aria-modal="true">
          <div className="bg-paper max-w-md w-full p-7 anim-pop">
            <h2 className="font-serif text-3xl font-semibold">Завершить тест?</h2>
            <p className="mt-3 text-slate2 leading-relaxed">Отвечено {answered} из {qs.length}. После завершения изменить ответы будет нельзя.</p>
            {err && <p role="alert" className="mt-3 text-sm text-bad">{err}</p>}
            <div className="mt-6 flex gap-3">
              <button onClick={() => setConfirm(false)} disabled={busy} className="flex-1 py-3.5 text-sm font-semibold tracking-[0.12em] border border-stone bg-white">ВЕРНУТЬСЯ</button>
              <button onClick={finish} disabled={busy || answered < qs.length} className="flex-1 py-3.5 text-sm font-semibold tracking-[0.12em] bg-ink text-paper disabled:opacity-50">{busy ? "ОТПРАВКА…" : "ЗАВЕРШИТЬ"}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
