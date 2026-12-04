alter table public.admin_accounts
  add column if not exists password_hash text;

comment on column public.admin_accounts.password_hash is
  'Server-only PBKDF2 hash for password-based admin accounts.';
