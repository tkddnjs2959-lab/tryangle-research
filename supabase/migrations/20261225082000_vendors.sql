-- 임대인·광고·촬영처럼 거래하는 업체의 연락처와 입금 계좌를 보관한다.
create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  category text not null check (category in ('rent','marketing','production','utilities','supplies','other')),
  contact_name text not null default '' check (char_length(contact_name) <= 50),
  phone text not null default '' check (char_length(phone) <= 30),
  email text not null default '' check (char_length(email) <= 200),
  address text not null default '' check (char_length(address) <= 200),
  business_number text not null default '' check (business_number ~ '^([0-9]{10})?$'),
  bank_name text not null default '' check (char_length(bank_name) <= 30),
  account_number text not null default '' check (char_length(account_number) <= 40),
  account_holder text not null default '' check (char_length(account_holder) <= 50),
  memo text not null default '' check (char_length(memo) <= 2000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index vendors_name_key on public.vendors (lower(btrim(name)));
alter table public.vendors enable row level security;
revoke all on public.vendors from anon, authenticated;
grant all on public.vendors to service_role;
