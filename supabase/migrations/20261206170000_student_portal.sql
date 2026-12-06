create table public.student_accounts (
 student_id uuid primary key references public.coaching_students(id) on delete cascade,
 login_id text not null unique check (login_id ~ '^[a-z]{1,12}\.[a-z]{1,20}[0-9]{4}$'),
 password_hash text not null,
 must_change_password boolean not null default true,
 active boolean not null default true,
 failed_logins integer not null default 0,
 locked_at timestamptz,
 issued_at timestamptz not null default now(),
 last_login_at timestamptz,
 updated_at timestamptz not null default now()
);
create table public.student_sessions (
 token_hash text primary key,
 student_id uuid not null references public.student_accounts(student_id) on delete cascade,
 expires_at timestamptz not null,
 revoked_at timestamptz,
 created_at timestamptz not null default now()
);
create index student_sessions_student on public.student_sessions(student_id);
create table public.portal_announcements (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(title) between 1 and 160),
 body text not null check (char_length(body) between 1 and 5000),
 audience text not null check (audience in ('all','students','staff','class','student')),
 class_id uuid references public.learning_classes(id) on delete cascade,
 student_id uuid references public.coaching_students(id) on delete cascade,
 published boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check ((audience='class' and class_id is not null and student_id is null) or (audience='student' and student_id is not null and class_id is null) or (audience in ('all','students','staff') and class_id is null and student_id is null))
);
create table public.lesson_feedback (
 id uuid primary key default gen_random_uuid(),
 session_id uuid not null references public.lesson_sessions(id) on delete cascade,
 student_id uuid not null references public.coaching_students(id) on delete cascade,
 body text not null check (char_length(body) between 1 and 3000),
 published boolean not null default false,
 author_name text not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(session_id)
);
alter table public.student_accounts enable row level security;
alter table public.student_sessions enable row level security;
alter table public.portal_announcements enable row level security;
alter table public.lesson_feedback enable row level security;
revoke all on public.student_accounts, public.student_sessions, public.portal_announcements, public.lesson_feedback from anon,authenticated;
grant all on public.student_accounts, public.student_sessions, public.portal_announcements, public.lesson_feedback to service_role;
create function public.student_login_result(account uuid, expected_hash text, succeeded boolean, session_token text)
returns boolean language plpgsql security invoker set search_path=public as $$
declare a public.student_accounts;
begin
 select * into a from public.student_accounts where student_id=account for update;
 if not found or not a.active or a.locked_at is not null or a.password_hash<>expected_hash then return false; end if;
 if succeeded then
  if session_token !~ '^[0-9a-f]{64}$' then raise exception 'Invalid token'; end if;
  update public.student_accounts set failed_logins=0,last_login_at=now() where student_id=account;
  insert into public.student_sessions(token_hash,student_id,expires_at) values(session_token,account,now()+interval '8 hours');
  return true;
 end if;
 update public.student_accounts set failed_logins=failed_logins+1,locked_at=case when failed_logins+1>=5 then now() else null end where student_id=account;
 if a.failed_logins+1>=5 then update public.student_sessions set revoked_at=now() where student_id=account and revoked_at is null; end if;
 return false;
end $$;
revoke all on function public.student_login_result(uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function public.student_login_result(uuid,text,boolean,text) to service_role;
