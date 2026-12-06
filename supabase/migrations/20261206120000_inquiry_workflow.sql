create table if not exists public.inquiry_workflow (
  inquiry_id uuid primary key references public.inquiries(id) on delete cascade,
  stage text not null default 'new' check (stage in ('new','contact_due','appointment','consulted','registered','closed')),
  assignee text,
  next_contact_on date,
  appointment_on date,
  note text,
  updated_at timestamptz not null default now()
);

create index if not exists inquiry_workflow_next_contact_idx on public.inquiry_workflow(next_contact_on);
alter table public.inquiry_workflow enable row level security;
revoke all on public.inquiry_workflow from anon, authenticated;
grant all on public.inquiry_workflow to service_role;
