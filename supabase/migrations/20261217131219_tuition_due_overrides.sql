create table public.tuition_due_overrides (
 student_id uuid not null references public.coaching_students(id) on delete cascade,
 kind text not null check (kind in ('pair','private')),
 cycle_on date not null,
 due_on date not null,
 updated_by text not null,
 updated_at timestamptz not null default now(),
 primary key(student_id,kind,cycle_on)
);
alter table public.tuition_due_overrides enable row level security;
revoke all on public.tuition_due_overrides from anon, authenticated;
grant all on public.tuition_due_overrides to service_role;