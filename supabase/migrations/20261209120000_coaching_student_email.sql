alter table public.coaching_students add column if not exists email text;
alter table public.coaching_students drop constraint if exists coaching_students_email_length_check;
alter table public.coaching_students add constraint coaching_students_email_length_check check (email is null or char_length(email) <= 254);
