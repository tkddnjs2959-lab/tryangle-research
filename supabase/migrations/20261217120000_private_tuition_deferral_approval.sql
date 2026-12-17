create table public.private_tuition_deferrals (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.coaching_students(id),
 due_on date not null, requested_due_on date not null,
 reason text not null check (char_length(reason) between 1 and 500),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 requested_by text not null, decided_by text, decided_at timestamptz,
 created_at timestamptz not null default now(),
 unique(student_id,due_on), check(requested_due_on>due_on)
);
alter table public.private_tuition_deferrals enable row level security;
revoke all on public.private_tuition_deferrals from anon, authenticated;
grant all on public.private_tuition_deferrals to service_role;
