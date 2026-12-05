alter table public.coaching_students
  add column if not exists photo_path text;

comment on column public.coaching_students.photo_path is
  'Private Supabase Storage object path for the optimized student photo.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-photos', 'student-photos', false, 300000, array['image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
