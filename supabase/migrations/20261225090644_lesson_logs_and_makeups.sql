-- 수업 일지, 학생 수업 카드, 대본 보관함, 보강 관리에 쓰는 표. 기존 표와 자료는 바꾸지 않는다.
create table public.scripts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  source text not null default '' check (char_length(source) <= 200),
  mood text not null default '' check (char_length(mood) <= 100),
  fits text not null default '' check (char_length(fits) <= 300),
  link text not null default '' check (char_length(link) <= 500 and (link = '' or link ~ '^https?://')),
  memo text not null default '' check (char_length(memo) <= 4000),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index scripts_title_key on public.scripts (lower(btrim(title)));

create table public.lesson_logs (
  session_id uuid primary key references public.lesson_sessions(id) on delete restrict,
  student_id uuid not null references public.coaching_students(id) on delete cascade,
  did text not null default '' check (char_length(did) <= 1000),
  improve text not null default '' check (char_length(improve) <= 1000),
  next_plan text not null default '' check (char_length(next_plan) <= 1000),
  script_id uuid references public.scripts(id) on delete set null,
  script_fit text check (script_fit in ('good','soso','bad')),
  author_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lesson_logs_student_idx on public.lesson_logs (student_id);
create index lesson_logs_script_idx on public.lesson_logs (script_id) where script_id is not null;

create table public.student_cards (
  student_id uuid primary key references public.coaching_students(id) on delete cascade,
  goal text not null default '' check (char_length(goal) <= 500),
  image text not null default '' check (char_length(image) <= 500),
  strengths text not null default '' check (char_length(strengths) <= 500),
  improvements text not null default '' check (char_length(improvements) <= 500),
  avoid text not null default '' check (char_length(avoid) <= 500),
  updated_by text not null,
  updated_at timestamptz not null default now()
);

-- 보강 날짜를 잡았거나(planned) 보강하지 않기로 한(waived) 원래 수업. 잡은 보강 수업을 시간표에서 지우면 다시 대기 목록으로 돌아간다.
create table public.lesson_makeups (
  original_session_id uuid primary key references public.lesson_sessions(id) on delete cascade,
  status text not null check (status in ('planned','waived')),
  makeup_session_id uuid unique references public.lesson_sessions(id) on delete cascade,
  updated_by text not null,
  updated_at timestamptz not null default now(),
  check ((status = 'planned') = (makeup_session_id is not null)),
  check (makeup_session_id is null or makeup_session_id <> original_session_id)
);

alter table public.scripts enable row level security;
alter table public.lesson_logs enable row level security;
alter table public.student_cards enable row level security;
alter table public.lesson_makeups enable row level security;
revoke all on public.scripts, public.lesson_logs, public.student_cards, public.lesson_makeups from anon, authenticated;
grant all on public.scripts, public.lesson_logs, public.student_cards, public.lesson_makeups to service_role;
