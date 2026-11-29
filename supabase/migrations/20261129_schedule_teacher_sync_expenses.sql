-- 학생의 담당 변경 시 아직 진행하지 않은 수업 회차에만 반영한다.
create or replace function public.sync_future_lesson_teachers()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.homeroom_teacher is not distinct from new.homeroom_teacher
     and old.assistant_teacher is not distinct from new.assistant_teacher then return new; end if;
  if exists (
    select 1 from public.lesson_sessions l
    join public.lesson_sessions other on other.lesson_date = l.lesson_date
      and other.id <> l.id and other.student_id <> l.student_id
      and other.start_time < l.end_time and other.end_time > l.start_time
      and other.teacher_name = case
        when l.teacher_name = old.homeroom_teacher then new.homeroom_teacher
        when l.teacher_name = old.assistant_teacher then new.assistant_teacher
        else l.teacher_name end
    where l.student_id = new.id and l.lesson_date >= (now() at time zone 'Asia/Seoul')::date
      and l.teacher_name is distinct from case
        when l.teacher_name = old.homeroom_teacher then new.homeroom_teacher
        when l.teacher_name = old.assistant_teacher then new.assistant_teacher
        else l.teacher_name end
      and (other.start_time <> l.start_time or other.end_time <> l.end_time
        or (select count(*) from public.lesson_sessions x
            where x.lesson_date=l.lesson_date and x.start_time=l.start_time and x.end_time=l.end_time
              and x.teacher_name=other.teacher_name and x.id<>l.id) >= 2)
  ) then raise exception '변경할 선생님의 예정 수업 시간에 다른 수업이 있습니다.'; end if;
  update public.lesson_sessions l
    set teacher_name = case
      when l.teacher_name = old.homeroom_teacher then new.homeroom_teacher
      when l.teacher_name = old.assistant_teacher then new.assistant_teacher
      else l.teacher_name end
    where l.student_id = new.id and l.lesson_date >= (now() at time zone 'Asia/Seoul')::date
      and l.teacher_name is distinct from case
        when l.teacher_name = old.homeroom_teacher then new.homeroom_teacher
        when l.teacher_name = old.assistant_teacher then new.assistant_teacher
        else l.teacher_name end;
  return new;
end $$;
drop trigger if exists coaching_student_teacher_sync on public.coaching_students;
create trigger coaching_student_teacher_sync after update of homeroom_teacher, assistant_teacher on public.coaching_students
for each row execute function public.sync_future_lesson_teachers();

create or replace view public.coaching_first_lesson_dates as
select student_id, min(lesson_date) as first_lesson_date from public.lesson_sessions group by student_id;
revoke all on public.coaching_first_lesson_dates from anon, authenticated;

create table if not exists public.operating_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null,
  category text not null check (category in ('trainer','rent','marketing','utilities','supplies','other')),
  description text not null,
  amount numeric(14,0) not null check(amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists operating_expenses_date_idx on public.operating_expenses(expense_date);
alter table public.operating_expenses enable row level security;
revoke all on public.operating_expenses from anon, authenticated;