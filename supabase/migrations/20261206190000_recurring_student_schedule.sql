alter table public.coaching_students add column weekly_schedule jsonb not null default '[]'::jsonb
  check (jsonb_typeof(weekly_schedule) = 'array');
alter table public.lesson_sessions add column schedule_source text not null default 'manual'
  check (schedule_source in ('manual','recurring'));
alter table public.lesson_sessions add column recurrence_key text;
alter table public.lesson_sessions add constraint lesson_sessions_recurrence_key_unique unique(recurrence_key);
create table public.schedule_week_exceptions (
 student_id uuid not null references public.coaching_students(id) on delete cascade,
 week_start date not null,
 slot_key text not null,
 created_at timestamptz not null default now(),
 primary key(student_id,week_start,slot_key)
);
create table public.schedule_cleared_weeks (
 week_start date primary key,
 cleared_at timestamptz not null default now()
);
alter table public.schedule_week_exceptions enable row level security;
alter table public.schedule_cleared_weeks enable row level security;
revoke all on public.schedule_week_exceptions,public.schedule_cleared_weeks from anon,authenticated;
grant all on public.schedule_week_exceptions,public.schedule_cleared_weeks to service_role;
