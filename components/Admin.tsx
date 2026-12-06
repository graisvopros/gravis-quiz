"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Logo from "@/components/Logo";
import { formatDuration } from "@/lib/scoring";

type Row = {
  id: string; status: "in_progress" | "completed"; startedAt: string; finishedAt: string | null;
  score: number | null; total: number | null; percent: number | null; durationSeconds: number | null;
  level: string | null; fullName: string; jobTitle: string;
};
type Item = { id: string; order: number; category: string; text: string; options: string[]; correctIndex: number; selectedIndex: number | null; isCorrect: boolean | null; points: number };
type Detail = { attempt: Row; items: Item[] };
type SortKey = "score" | "percent" | "date" | "time";

const LETTERS = ["А", "Б", "В", "Г"];
const dt = (s: string | null) => (s ? new Date(s).toLocaleString("ru-RU", { timeZone: "Asia/Bishkek", dateStyle: "short", timeStyle: "short" }) : "—");
const dayKey = (s: string) => new Date(s).toLocaleDateString("sv-SE", { timeZone: "Asia/Bishkek" }); // YYYY-MM-DD

export default function Admin() {
  const [state, setState] = useState<"checking" | "login" | "ready">("checking");
  const [pw, setPw] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(true);
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<"list" | "rating">("list");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "completed" | "in_progress">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "date", dir: -1 });
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/data", { cache: "no-store" });
    if (r.status === 401) { setState("login"); return; }
    const d = await r.json();
    if (!r.ok) { setMsg(d.error || "Ошибка загрузки"); setState("ready"); return; }
    setRows(d.attempts); setOpen(d.registrationOpen); setState("ready");
  }, []);

  useEffect(() => { load(); }, [load]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault(); setLoginErr("");
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    const d = await r.json();
    if (!r.ok) { setLoginErr(d.error || "Ошибка входа"); return; }
    setPw(""); setState("checking"); load();
  };
  const logout = async () => { await fetch("/api/admin/logout", { method: "POST" }); setRows([]); setState("login"); };

  const completed = useMemo(() => rows.filter((r) => r.status === "completed"), [rows]);
  const stats = useMemo(() => {
    const n = completed.length;
    const avgScore = n ? completed.reduce((a, r) => a + (r.score ?? 0), 0) / n : 0;
    const avgPct = n ? completed.reduce((a, r) => a + (r.percent ?? 0), 0) / n : 0;
    const max = n ? Math.max(...completed.map((r) => r.score ?? 0)) : null;
    const min = n ? Math.min(...completed.map((r) => r.score ?? 0)) : null;
    return { total: rows.length, done: n, inProgress: rows.length - n, avgScore, avgPct, max, min };
  }, [rows, completed]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (s && !r.fullName.toLowerCase().includes(s)) return false;
      const d = dayKey(r.startedAt);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });
    const val = (r: Row) => sort.key === "score" ? (r.score ?? -1) : sort.key === "percent" ? (r.percent ?? -1) : sort.key === "time" ? (r.durationSeconds ?? Infinity) : new Date(r.startedAt).getTime();
    list = [...list].sort((a, b) => (val(a) - val(b)) * sort.dir);
    return list;
  }, [rows, q, status, from, to, sort]);

  const rating = useMemo(() => [...completed].sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (a.durationSeconds ?? 0) - (b.durationSeconds ?? 0)), [completed]);

  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === "time" ? 1 : -1 }));
  const arrow = (k: SortKey) => (sort.key === k ? (sort.dir === 1 ? " ↑" : " ↓") : "");

  const openDetail = async (id: string) => {
    setDetailLoading(true); setDetail(null);
    const r = await fetch(`/api/admin/attempts/${id}`, { cache: "no-store" });
    const d = await r.json();
    setDetailLoading(false);
    if (!r.ok) { setMsg(d.error || "Ошибка"); return; }
    setDetail(d);
  };
  const del = async (r: Row) => {
    if (!window.confirm(`Удалить запись «${r.fullName}» вместе со всеми ответами? Это нельзя отменить.`)) return;
    const res = await fetch(`/api/admin/attempts/${r.id}`, { method: "DELETE" });
    if (res.ok) { setDetail(null); setMsg("Запись удалена"); load(); } else setMsg("Не удалось удалить");
  };
  const toggleOpen = async () => {
    const res = await fetch("/api/admin/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registrationOpen: !open }) });
    if (res.ok) { setOpen(!open); setMsg(!open ? "Приём тестов открыт" : "Приём новых тестов закрыт"); } else setMsg("Не удалось изменить настройку");
  };
  const doReset = async () => {
    const res = await fetch("/api/admin/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: resetText }) });
    if (res.ok) { setResetOpen(false); setResetText(""); setMsg("Все результаты удалены"); load(); } else setMsg("Не удалось сбросить");
  };

  if (state === "checking") return <div className="min-h-screen grid place-items-center text-sm text-slate2">Загрузка…</div>;

  if (state === "login") {
    return (
      <main className="min-h-screen bg-ink grid place-items-center p-5">
        <form onSubmit={login} className="bg-paper w-full max-w-sm p-8 anim-rise">
          <Logo />
          <h1 className="font-serif text-3xl font-semibold mt-8">Вход для администратора</h1>
          <label htmlFor="pw" className="block text-sm font-medium mt-6">Пароль</label>
          <input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" autoFocus
            className="mt-2 w-full border border-stone bg-white px-4 py-3.5 outline-none focus:border-ink" />
          {loginErr && <p role="alert" className="mt-3 text-sm text-bad">{loginErr}</p>}
          <button className="mt-6 w-full bg-ink text-paper py-3.5 text-sm font-semibold tracking-[0.16em]">ВОЙТИ</button>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-paper">
      <header className="bg-ink text-paper">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <Logo light />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button onClick={toggleOpen} className={`px-4 py-2 border ${open ? "border-white/30" : "bg-bad border-bad"}`}>
              {open ? "Приём открыт · закрыть" : "Приём закрыт · открыть"}
            </button>
            <a href="/api/admin/export" className="px-4 py-2 border border-white/30">Экспорт CSV</a>
            <button onClick={load} className="px-4 py-2 border border-white/30">Обновить</button>
            <button onClick={logout} className="px-4 py-2 border border-white/30">Выйти</button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8">
        {msg && <div className="mb-5 bg-sand px-4 py-3 text-sm flex justify-between" role="status">{msg}<button onClick={() => setMsg("")} aria-label="Закрыть">✕</button></div>}

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-stone border border-stone">
          {[
            ["Участников", stats.total],
            ["Завершили тест", stats.done],
            ["Не завершили", stats.inProgress],
            ["Средний балл", stats.done ? stats.avgScore.toFixed(1) : "—"],
            ["Средний процент", stats.done ? `${stats.avgPct.toFixed(1)}%` : "—"],
            ["Лучший результат", stats.max ?? "—"],
            ["Худший результат", stats.min ?? "—"],
          ].map(([l, v]) => (
            <div key={String(l)} className="bg-white p-5">
              <div className="text-xs text-slate2">{l}</div>
              <div className="font-serif text-4xl font-semibold mt-1 tabnum">{v}</div>
            </div>
          ))}
          <div className="bg-white p-5 flex items-end">
            <button onClick={() => setResetOpen(true)} className="text-sm text-bad underline underline-offset-4">Сбросить все результаты</button>
          </div>
        </section>

        <div className="mt-8 flex gap-6 border-b border-stone">
          {([["list", "Участники"], ["rating", "Рейтинг"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`pb-3 text-sm font-semibold ${tab === k ? "border-b-2 border-ink" : "text-slate2"}`}>{l}</button>
          ))}
        </div>

        {tab === "list" && (
          <>
            <div className="mt-5 flex flex-wrap gap-3 items-end">
              <div>
                <label className="block text-xs text-slate2 mb-1" htmlFor="s">Поиск по имени</label>
                <input id="s" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Фамилия или имя" className="border border-stone bg-white px-3 py-2.5 text-sm w-56 outline-none focus:border-ink" />
              </div>
              <div>
                <label className="block text-xs text-slate2 mb-1" htmlFor="st">Статус</label>
                <select id="st" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="border border-stone bg-white px-3 py-2.5 text-sm">
                  <option value="all">Все</option><option value="completed">Завершённые</option><option value="in_progress">Не завершённые</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate2 mb-1" htmlFor="f">Дата с</label>
                <input id="f" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="border border-stone bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-slate2 mb-1" htmlFor="t">по</label>
                <input id="t" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="border border-stone bg-white px-3 py-2 text-sm" />
              </div>
              {(q || from || to || status !== "all") && <button onClick={() => { setQ(""); setFrom(""); setTo(""); setStatus("all"); }} className="text-sm underline underline-offset-4 pb-2">Сбросить фильтры</button>}
            </div>

            <div className="mt-5 overflow-x-auto border border-stone bg-white">
              <table className="w-full text-sm min-w-[820px]">
                <thead className="bg-sand text-left">
                  <tr>
                    <th className="p-3 font-semibold">Имя</th>
                    <th className="p-3 font-semibold">Должность</th>
                    <th className="p-3 font-semibold"><button onClick={() => toggleSort("score")}>Баллы{arrow("score")}</button></th>
                    <th className="p-3 font-semibold"><button onClick={() => toggleSort("percent")}>Процент{arrow("percent")}</button></th>
                    <th className="p-3 font-semibold"><button onClick={() => toggleSort("time")}>Время{arrow("time")}</button></th>
                    <th className="p-3 font-semibold"><button onClick={() => toggleSort("date")}>Дата{arrow("date")}</button></th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} className="border-t border-stone hover:bg-paper cursor-pointer" onClick={() => openDetail(r.id)}>
                      <td className="p-3 font-medium">{r.fullName}{r.status === "in_progress" && <span className="ml-2 text-xs bg-sand px-2 py-0.5">не завершён</span>}</td>
                      <td className="p-3 text-slate2">{r.jobTitle || "—"}</td>
                      <td className="p-3 tabnum">{r.status === "completed" ? `${r.score}/${r.total}` : "—"}</td>
                      <td className="p-3 tabnum">{r.percent != null ? `${Math.round(r.percent)}%` : "—"}</td>
                      <td className="p-3 tabnum">{formatDuration(r.durationSeconds)}</td>
                      <td className="p-3 tabnum">{dt(r.finishedAt ?? r.startedAt)}</td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <button className="underline underline-offset-4 mr-4" onClick={(e) => { e.stopPropagation(); openDetail(r.id); }}>Ответы</button>
                        <button className="text-bad underline underline-offset-4" onClick={(e) => { e.stopPropagation(); del(r); }}>Удалить</button>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-slate2">Ничего не найдено. Отправьте сотрудникам ссылку на тест или измените фильтры.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === "rating" && (
          <div className="mt-5 overflow-x-auto border border-stone bg-white">
            <table className="w-full text-sm min-w-[640px]">
              <thead className="bg-sand text-left"><tr><th className="p-3 w-14">Место</th><th className="p-3">Имя</th><th className="p-3">Должность</th><th className="p-3">Баллы</th><th className="p-3">Процент</th><th className="p-3">Время</th></tr></thead>
              <tbody>
                {rating.map((r, i) => (
                  <tr key={r.id} className="border-t border-stone hover:bg-paper cursor-pointer" onClick={() => openDetail(r.id)}>
                    <td className="p-3 font-serif text-xl tabnum">{i + 1}</td>
                    <td className="p-3 font-medium">{r.fullName}</td>
                    <td className="p-3 text-slate2">{r.jobTitle || "—"}</td>
                    <td className="p-3 tabnum">{r.score}/{r.total}</td>
                    <td className="p-3 tabnum">{Math.round(r.percent ?? 0)}%</td>
                    <td className="p-3 tabnum">{formatDuration(r.durationSeconds)}</td>
                  </tr>
                ))}
                {rating.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-slate2">Рейтинг появится, когда первый сотрудник завершит тест.</td></tr>}
              </tbody>
            </table>
            <p className="p-3 text-xs text-slate2 border-t border-stone">При равных баллах выше стоит тот, кто справился быстрее.</p>
          </div>
        )}
      </div>

      {(detail || detailLoading) && (
        <div className="fixed inset-0 bg-ink/60 z-30 overflow-y-auto anim-fade" onClick={() => setDetail(null)}>
          <div className="max-w-3xl mx-auto my-0 sm:my-8 bg-paper min-h-screen sm:min-h-0 anim-pop" onClick={(e) => e.stopPropagation()}>
            {detailLoading && <div className="p-10 text-center text-slate2">Загрузка…</div>}
            {detail && (
              <>
                <div className="p-6 sm:p-8 bg-ink text-paper flex justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-3xl font-semibold">{detail.attempt.fullName}</h2>
                    <p className="text-stone/80 text-sm mt-1">{detail.attempt.jobTitle || "Должность не указана"} · {dt(detail.attempt.finishedAt ?? detail.attempt.startedAt)}</p>
                    {detail.attempt.status === "completed" ? (
                      <p className="mt-4 text-lg">
                        <span className="font-serif text-4xl font-semibold">{detail.attempt.score}/{detail.attempt.total}</span>
                        <span className="ml-3">{Math.round(detail.attempt.percent ?? 0)}% · {formatDuration(detail.attempt.durationSeconds)}</span>
                        <span className="block text-sm text-stone/80 mt-1">{detail.attempt.level}</span>
                      </p>
                    ) : <p className="mt-4 text-sm bg-white/10 inline-block px-3 py-1">Попытка не завершена. Показаны сохранённые ответы, баллы не начислены.</p>}
                  </div>
                  <button onClick={() => setDetail(null)} aria-label="Закрыть" className="text-2xl self-start">✕</button>
                </div>
                <ol className="p-4 sm:p-8 grid gap-6">
                  {detail.items.map((it) => (
                    <li key={it.id} className="bg-white border border-stone p-4 sm:p-5">
                      <div className="flex justify-between gap-3 text-xs text-slate2"><span>Вопрос {it.order} · {it.category}</span>
                        <span className={`font-semibold ${it.isCorrect === true ? "text-ok" : it.isCorrect === false ? "text-bad" : ""}`}>
                          {it.selectedIndex == null ? "Нет ответа · 0 баллов" : it.isCorrect === true ? "Верно · 1 балл" : it.isCorrect === false ? "Неверно · 0 баллов" : "Не оценён"}
                        </span></div>
                      <p className="font-serif text-xl font-semibold mt-2 leading-snug">{it.text}</p>
                      <ul className="mt-4 grid gap-2">
                        {it.options.map((o, i) => {
                          const isSel = it.selectedIndex === i, isRight = it.correctIndex === i;
                          const cls = isRight ? "bg-okbg border-ok" : isSel ? "bg-badbg border-bad" : "border-stone";
                          return (
                            <li key={i} className={`border px-3 py-2.5 text-sm flex gap-3 ${cls}`}>
                              <span className="font-serif w-5 shrink-0">{LETTERS[i]}</span>
                              <span className="flex-1">{o}</span>
                              <span className="text-xs shrink-0 text-right">
                                {isSel && <span className={isRight ? "text-ok font-semibold" : "text-bad font-semibold"}>Выбор сотрудника</span>}
                                {isRight && <span className="block text-ok font-semibold">Правильный ответ</span>}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  ))}
                </ol>
                <div className="p-6 sm:p-8 border-t border-stone flex flex-wrap justify-between items-center gap-3">
                  <div className="font-serif text-2xl font-semibold">
                    Итог: {detail.attempt.status === "completed" ? `${detail.attempt.score} из ${detail.attempt.total} (${Math.round(detail.attempt.percent ?? 0)}%)` : "тест не завершён"}
                  </div>
                  <button onClick={() => del(detail.attempt)} className="text-bad underline underline-offset-4 text-sm">Удалить запись</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {resetOpen && (
        <div className="fixed inset-0 bg-ink/70 grid place-items-center p-5 z-40" role="dialog" aria-modal="true">
          <div className="bg-paper max-w-md w-full p-7 anim-pop">
            <h2 className="font-serif text-3xl font-semibold">Сбросить все результаты?</h2>
            <p className="mt-3 text-slate2 text-sm leading-relaxed">Будут безвозвратно удалены все участники, попытки и ответы. Вопросы останутся. Чтобы подтвердить, введите слово СБРОСИТЬ.</p>
            <input value={resetText} onChange={(e) => setResetText(e.target.value)} className="mt-4 w-full border border-stone bg-white px-4 py-3 outline-none focus:border-ink" />
            <div className="mt-5 flex gap-3">
              <button onClick={() => { setResetOpen(false); setResetText(""); }} className="flex-1 py-3 border border-stone bg-white text-sm font-semibold">ОТМЕНА</button>
              <button onClick={doReset} disabled={resetText !== "СБРОСИТЬ"} className="flex-1 py-3 bg-bad text-white text-sm font-semibold disabled:opacity-40">СБРОСИТЬ</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
