create function public.clear_approved_tuition_override() returns trigger language plpgsql security invoker set search_path = public, pg_temp as $$
begin
 if tg_table_name='coaching_monthly_registrations' then
  if new.deferral_status='approved' then
   delete from public.tuition_due_overrides where student_id=new.student_id and kind='pair' and cycle_on=new.service_month;
  end if;
 else
  if new.status='approved' then
   delete from public.tuition_due_overrides where student_id=new.student_id and kind='private' and cycle_on=new.due_on;
  end if;
 end if;
 return null;
end $$;
revoke all on function public.clear_approved_tuition_override() from public,anon,authenticated;
grant execute on function public.clear_approved_tuition_override() to service_role;
create trigger clear_pair_override_on_approval after insert or update of deferral_status,deferral_requested_due_on on public.coaching_monthly_registrations for each row execute function public.clear_approved_tuition_override();
create trigger clear_private_override_on_approval after insert or update of status,requested_due_on on public.private_tuition_deferrals for each row execute function public.clear_approved_tuition_override();
