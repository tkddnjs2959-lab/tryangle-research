drop function public.trainer_login_result(uuid,text,boolean);
create function public.trainer_login_result(account uuid, expected_hash text, succeeded boolean, session_token text)
returns boolean language plpgsql security invoker set search_path=public as $$
declare a public.trainer_accounts;
begin
 select * into a from public.trainer_accounts where id=account for update;
 if not found or not a.active or a.locked_at is not null or a.password_hash<>expected_hash then return false; end if;
 if succeeded then
  if session_token !~ '^[0-9a-f]{64}$' then raise exception 'Invalid token'; end if;
  update public.trainer_accounts set failed_logins=0 where id=account;
  insert into public.trainer_sessions(token_hash,account_id,expires_at) values(session_token,account,now()+interval '8 hours');
  return true;
 end if;
 update public.trainer_accounts set failed_logins=failed_logins+1,locked_at=case when failed_logins+1>=5 then now() else null end where id=account;
 if a.failed_logins+1>=5 then update public.trainer_sessions set revoked_at=now() where account_id=account and revoked_at is null; end if;
 return false;
end $$;
revoke all on function public.trainer_login_result(uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function public.trainer_login_result(uuid,text,boolean,text) to service_role;

create function public.record_login_failure(client_ip text) returns integer language plpgsql security invoker set search_path=public as $$
declare r public.admin_login_attempts; n integer;
begin
 insert into admin_login_attempts(ip,fails,window_start) values(client_ip,0,now()) on conflict(ip) do nothing;
 select * into r from admin_login_attempts where ip=client_ip for update;
 n:=case when r.window_start<now()-interval '15 minutes' then 1 else r.fails+1 end;
 update admin_login_attempts set fails=n,window_start=case when r.window_start<now()-interval '15 minutes' then now() else r.window_start end,
 locked_until=case when n>=5 then now()+interval '15 minutes' else null end,updated_at=now() where ip=client_ip;
 return case when n>=5 then 900 else null end;
end $$;
revoke all on function public.record_login_failure(text) from public,anon,authenticated;
grant execute on function public.record_login_failure(text) to service_role;
