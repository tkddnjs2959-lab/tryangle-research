alter table public.trainer_accounts
  add column if not exists age integer,
  add column if not exists phone text,
  add column if not exists address text,
  add column if not exists email text,
  add column if not exists registered_on date,
  add column if not exists memo text;
update public.trainer_accounts
set registered_on = (created_at at time zone 'Asia/Seoul')::date
where registered_on is null;
alter table public.trainer_accounts
  alter column registered_on set default current_date,
  alter column registered_on set not null;
alter table public.trainer_accounts
  add constraint trainer_accounts_age_range check (age is null or age between 1 and 120),
  add constraint trainer_accounts_phone_length check (phone is null or char_length(phone) <= 30),
  add constraint trainer_accounts_address_length check (address is null or char_length(address) <= 300),
  add constraint trainer_accounts_email_length check (email is null or char_length(email) <= 254),
  add constraint trainer_accounts_memo_length check (memo is null or char_length(memo) <= 2000);
