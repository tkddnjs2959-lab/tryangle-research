alter table public.coaching_students
  add column weekly_schedule_effective_on date not null default current_date;

create table public.student_weekly_schedule_versions (
  student_id uuid not null references public.coaching_students(id) on delete cascade,
  effective_on date not null,
  slots jsonb not null check (jsonb_typeof(slots)='array'),
  updated_at timestamptz not null default now(),
  primary key (student_id,effective_on)
);
alter table public.student_weekly_schedule_versions enable row level security;
revoke all on public.student_weekly_schedule_versions from anon,authenticated;
grant all on public.student_weekly_schedule_versions to service_role;

update public.coaching_students
set weekly_schedule_effective_on=coalesce(first_start_date,current_date);
insert into public.student_weekly_schedule_versions(student_id,effective_on,slots)
select id,weekly_schedule_effective_on,weekly_schedule from public.coaching_students;

create function public.track_student_weekly_schedule() returns trigger
language plpgsql security invoker set search_path=public as $$
declare changed boolean;
begin
  if tg_op='INSERT' then changed:=true;
  else changed:=new.weekly_schedule is distinct from old.weekly_schedule
    or new.weekly_schedule_effective_on is distinct from old.weekly_schedule_effective_on;
  end if;
  if changed then
    delete from public.student_weekly_schedule_versions
    where student_id=new.id and effective_on>new.weekly_schedule_effective_on;
    insert into public.student_weekly_schedule_versions(student_id,effective_on,slots,updated_at)
    values(new.id,new.weekly_schedule_effective_on,new.weekly_schedule,now())
    on conflict(student_id,effective_on) do update
      set slots=excluded.slots,updated_at=excluded.updated_at;
  end if;
  return new;
end $$;
create trigger track_student_weekly_schedule
after insert or update of weekly_schedule,weekly_schedule_effective_on on public.coaching_students
for each row execute function public.track_student_weekly_schedule();
