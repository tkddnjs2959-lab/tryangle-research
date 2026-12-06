alter table public.coaching_students add column if not exists university text;

alter table public.coaching_students drop constraint if exists coaching_students_level_check;
alter table public.coaching_students add constraint coaching_students_level_check
  check (level in ('상', '중상', '중', '중하', '하'));
