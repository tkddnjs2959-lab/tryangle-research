alter table public.trainer_accounts add column failed_logins integer not null default 0, add column locked_at timestamptz;
create function public.trainer_login_result(account uuid, expected_hash text, succeeded boolean)
returns boolean language plpgsql security invoker set search_path = public as $$
declare a public.trainer_accounts;
begin
  select * into a from public.trainer_accounts where id=account for update;
  if not found or not a.active or a.locked_at is not null or a.password_hash <> expected_hash then return false; end if;
  if succeeded then
    update public.trainer_accounts set failed_logins=0 where id=account;
    return true;
  end if;
  update public.trainer_accounts set failed_logins=failed_logins+1,
    locked_at=case when failed_logins+1>=5 then now() else null end where id=account;
  if a.failed_logins+1>=5 then
    update public.trainer_sessions set revoked_at=now() where account_id=account and revoked_at is null;
  end if;
  return false;
end $$;
revoke all on function public.trainer_login_result(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.trainer_login_result(uuid,text,boolean) to service_role;
