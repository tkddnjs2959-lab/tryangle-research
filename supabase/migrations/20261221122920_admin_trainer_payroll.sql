create table public.trainer_payroll (
 id uuid primary key default gen_random_uuid(), trainer_id uuid not null references public.trainer_accounts(id),
 payroll_month date not null check(extract(day from payroll_month)=1), teacher_name text not null,
 base_amount bigint not null default 0 check(base_amount>=0), lesson_amount bigint not null default 0 check(lesson_amount>=0),
 allowance_amount bigint not null default 0 check(allowance_amount>=0), bonus_amount bigint not null default 0 check(bonus_amount>=0),
 income_tax bigint not null default 0 check(income_tax>=0), local_tax bigint not null default 0 check(local_tax>=0),
 insurance_amount bigint not null default 0 check(insurance_amount>=0), other_deduction bigint not null default 0 check(other_deduction>=0),
 calculation_note text not null default '' check(char_length(calculation_note)<=3000), memo text not null default '' check(char_length(memo)<=2000),
 paid_on date, updated_by text not null, updated_at timestamptz not null default now(), created_at timestamptz not null default now(),
 unique(trainer_id,payroll_month),
 check(base_amount+lesson_amount+allowance_amount+bonus_amount>=income_tax+local_tax+insurance_amount+other_deduction)
);
alter table public.trainer_payroll enable row level security;
revoke all on public.trainer_payroll from anon,authenticated;
grant all on public.trainer_payroll to service_role;
create table public.trainer_payroll_history (
 id uuid primary key default gen_random_uuid(), payroll_id uuid not null, operation text not null,
 before_data jsonb, after_data jsonb, changed_at timestamptz not null default now()
);
alter table public.trainer_payroll_history enable row level security;
revoke all on public.trainer_payroll_history from anon,authenticated;
grant all on public.trainer_payroll_history to service_role;
create function public.audit_trainer_payroll() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if tg_op='INSERT' then insert into public.trainer_payroll_history(payroll_id,operation,after_data) values(new.id,tg_op,to_jsonb(new));
 elsif tg_op='UPDATE' then insert into public.trainer_payroll_history(payroll_id,operation,before_data,after_data) values(new.id,tg_op,to_jsonb(old),to_jsonb(new));
 else insert into public.trainer_payroll_history(payroll_id,operation,before_data) values(old.id,tg_op,to_jsonb(old)); end if;
 return null;
end $$;
revoke all on function public.audit_trainer_payroll() from public,anon,authenticated;
grant execute on function public.audit_trainer_payroll() to service_role;
create trigger audit_trainer_payroll after insert or update or delete on public.trainer_payroll for each row execute function public.audit_trainer_payroll();
