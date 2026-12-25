-- 학생 상태가 바뀐 날짜를 자동으로 남긴다. 월별 신규·휴학·퇴원 지표에 쓴다.
create table public.student_status_changes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.coaching_students(id) on delete cascade,
  previous_status text,
  status text not null,
  changed_on date not null default ((now() at time zone 'Asia/Seoul')::date),
  reason text not null default '' check (char_length(reason) <= 300),
  created_at timestamptz not null default clock_timestamp()
);
create index student_status_changes_student_idx on public.student_status_changes (student_id, changed_on);
alter table public.student_status_changes enable row level security;
revoke all on public.student_status_changes from anon, authenticated;
grant all on public.student_status_changes to service_role;

create function public.track_student_status() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    insert into public.student_status_changes (student_id, status) values (new.id, new.status);
  elsif new.status is distinct from old.status then
    insert into public.student_status_changes (student_id, previous_status, status) values (new.id, old.status, new.status);
  end if;
  return null;
end $$;
revoke all on function public.track_student_status() from public, anon, authenticated;
grant execute on function public.track_student_status() to service_role;
create trigger track_student_status after insert or update of status on public.coaching_students
  for each row execute function public.track_student_status();
