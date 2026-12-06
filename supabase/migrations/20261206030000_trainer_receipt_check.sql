alter table public.coaching_monthly_registrations add column if not exists trainer_checked_at timestamptz;
alter table public.trainer_tuition_audit add column if not exists trainer_checked_at timestamptz;
