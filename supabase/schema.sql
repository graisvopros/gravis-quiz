-- GRAVIS QUIZ: схема базы данных. Выполнить один раз в Supabase -> SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  job_title text check (job_title is null or char_length(job_title) <= 120),
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  test_key text not null default 'main',
  sort_order int not null,
  category text not null,
  text text not null,
  options jsonb not null,
  correct_index int not null check (correct_index between 0 and 3),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (test_key, sort_order)
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  client_request_id uuid not null unique,
  participant_id uuid not null references public.participants(id) on delete cascade,
  test_key text not null default 'main',
  access_token uuid not null default gen_random_uuid(),
  status text not null default 'in_progress' check (status in ('in_progress','completed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score int,
  total int,
  percent numeric(5,2),
  duration_seconds int,
  level text
);
create index if not exists attempts_status_idx on public.attempts(status, finished_at desc);

create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  selected_index int not null check (selected_index between 0 and 3),
  correct_index int,
  is_correct boolean,
  answered_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);

create table if not exists public.admin_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.admin_settings(key, value) values ('registration_open', 'true'::jsonb)
on conflict (key) do nothing;

-- RLS: включена на всех таблицах, политик для anon/authenticated НЕТ.
-- Это значит, что через публичный ключ (anon) данные недоступны вообще.
-- Приложение работает только через серверные API-маршруты с service_role ключом,
-- который хранится в переменных окружения Vercel и никогда не попадает в браузер.
alter table public.participants enable row level security;
alter table public.questions enable row level security;
alter table public.attempts enable row level security;
alter table public.answers enable row level security;
alter table public.admin_settings enable row level security;

revoke all on public.participants, public.questions, public.attempts, public.answers, public.admin_settings from anon, authenticated;
