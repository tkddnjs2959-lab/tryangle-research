create table public.learning_classes (
 id uuid primary key default gen_random_uuid(), month date not null,
 name text not null check (char_length(name) between 1 and 80),
 student_ids uuid[] not null, notice text not null default '',
 created_at timestamptz not null default now(),
 check (cardinality(student_ids) between 1 and 2), check (extract(day from month)=1)
);
create table public.learning_plans (
 class_id uuid not null references public.learning_classes(id) on delete cascade,
 lesson_date date not null, start_time time not null, teacher_name text not null,
 topic text not null default '', content text not null default '', preparation text not null default '',
 updated_at timestamptz not null default now(), revision integer not null default 1,
 primary key (class_id,lesson_date,start_time,teacher_name)
);
create table public.lesson_attendance (
 session_id uuid primary key references public.lesson_sessions(id) on delete restrict,
 status text not null check(status in ('present','late','absent','canceled','closure')),
 deduct boolean, reason text not null default '', updated_by text not null,
 makeup_for uuid references public.lesson_sessions(id), updated_at timestamptz not null default now(),
 check (makeup_for is null or makeup_for<>session_id),
 check ((status in ('present','late') and deduct=true) or (status='closure' and deduct=false) or status in ('absent','canceled'))
);
create unique index attendance_makeup_once on public.lesson_attendance(makeup_for) where makeup_for is not null;
create table public.lesson_attendance_history (
 id bigint generated always as identity primary key, session_id uuid not null,
 previous jsonb, current jsonb not null, changed_at timestamptz not null default now()
);
create function public.audit_lesson_attendance() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 insert into public.lesson_attendance_history(session_id,previous,current) values(new.session_id,case when tg_op='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
 return new;
end $$;
create trigger attendance_history after insert or update on public.lesson_attendance for each row execute function public.audit_lesson_attendance();
create table public.lesson_packages (
 id uuid primary key default gen_random_uuid(), student_id uuid not null references public.coaching_students(id),
 starts_on date not null, paid_on date not null, amount integer not null check(amount>=0),
 created_at timestamptz not null default now(), unique(student_id,starts_on)
);
create index learning_classes_month on public.learning_classes(month);
create index lesson_packages_student on public.lesson_packages(student_id,starts_on);
alter table public.learning_classes enable row level security;
alter table public.learning_plans enable row level security;
alter table public.lesson_attendance enable row level security;
alter table public.lesson_attendance_history enable row level security;
alter table public.lesson_packages enable row level security;
revoke all on public.learning_classes,public.learning_plans,public.lesson_attendance,public.lesson_attendance_history,public.lesson_packages from anon,authenticated;
revoke all on function public.audit_lesson_attendance() from public,anon,authenticated;
grant all on public.learning_classes,public.learning_plans,public.lesson_attendance,public.lesson_attendance_history,public.lesson_packages to service_role;
grant usage,select on sequence public.lesson_attendance_history_id_seq to service_role;

