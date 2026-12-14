alter table public.coaching_monthly_registrations
  add column if not exists deferral_requested_due_on date,
  add column if not exists deferral_reason text,
  add column if not exists deferral_status text not null default 'none',
  add column if not exists deferral_decided_at timestamptz,
  add column if not exists deferral_decided_by text;

alter table public.coaching_monthly_registrations
  add constraint coaching_monthly_registrations_deferral_status_check
    check (deferral_status in ('none','pending','approved','rejected')),
  add constraint coaching_monthly_registrations_deferral_reason_length_check
    check (deferral_reason is null or char_length(deferral_reason) <= 500);
