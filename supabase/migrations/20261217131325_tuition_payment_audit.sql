create table public.tuition_payment_audit (
 id uuid primary key default gen_random_uuid(),
 source_table text not null,
 record_id uuid not null,
 operation text not null,
 before_data jsonb not null,
 after_data jsonb,
 changed_at timestamptz not null default now()
);
alter table public.tuition_payment_audit enable row level security;
revoke all on public.tuition_payment_audit from anon, authenticated;
grant all on public.tuition_payment_audit to service_role;
create function public.audit_tuition_payment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare old_data jsonb := to_jsonb(old); new_data jsonb;
begin
 if tg_op = 'UPDATE' then new_data := to_jsonb(new); end if;
 if tg_table_name = 'coaching_monthly_registrations' then
   if old_data->>'paid_date' is null and new_data->>'paid_date' is null then return null; end if;
   if (old_data->>'paid_date',old_data->>'tuition') is not distinct from (new_data->>'paid_date',new_data->>'tuition') then return null; end if;
 elsif tg_op = 'UPDATE' and (old_data->>'starts_on',old_data->>'paid_on',old_data->>'amount') is not distinct from (new_data->>'starts_on',new_data->>'paid_on',new_data->>'amount') then return null;
 end if;
 insert into public.tuition_payment_audit(source_table,record_id,operation,before_data,after_data)
 values(tg_table_name,(old_data->>'id')::uuid,tg_op,old_data,new_data);
 return null;
end $$;
revoke all on function public.audit_tuition_payment() from public, anon, authenticated;
create trigger audit_private_payment after update or delete on public.lesson_packages for each row execute function public.audit_tuition_payment();
create trigger audit_pair_payment after update of paid_date,tuition on public.coaching_monthly_registrations for each row execute function public.audit_tuition_payment();