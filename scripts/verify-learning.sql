begin;
do $$
declare account uuid; student uuid; original uuid; makeup uuid; blocked boolean:=false; i integer;
begin
 insert into trainer_accounts(login_id,display_name,teacher_name,password_hash) values('verification-'||gen_random_uuid(),'검증','검증 T','test-hash') returning id into account;
 for i in 1..5 loop
  if trainer_login_result(account,'test-hash',false,repeat('a',64)) then raise exception 'Invalid login accepted'; end if;
 end loop;
 if not exists(select 1 from trainer_accounts where id=account and failed_logins=5 and locked_at is not null) then raise exception 'Lock missing'; end if;
 if trainer_login_result(account,'test-hash',true,repeat('a',64)) then raise exception 'Locked account logged in'; end if;
 update trainer_accounts set password_hash='new-hash',failed_logins=0,locked_at=null where id=account;
 if trainer_login_result(account,'test-hash',true,repeat('a',64)) then raise exception 'Old password accepted'; end if;
 if not trainer_login_result(account,'new-hash',true,repeat('a',64)) then raise exception 'Reset failed'; end if;
 if not exists(select 1 from trainer_sessions where account_id=account) then raise exception 'Session missing'; end if;
 insert into coaching_students(name,lesson_plan,homeroom_teacher) values('검증 학생','one_lead','이주아 T') returning id into student;
 insert into lesson_sessions(student_id,lesson_date,start_time,end_time,teacher_name) values(student,'2099-01-05','08:00','09:00','이주아 T') returning id into original;
 insert into lesson_sessions(student_id,lesson_date,start_time,end_time,teacher_name) values(student,'2099-01-12','08:00','09:00','이주아 T') returning id into makeup;
 insert into lesson_attendance(session_id,status,deduct,updated_by) values(original,'canceled',false,'verification');
 insert into lesson_attendance(session_id,status,deduct,updated_by,makeup_for) values(makeup,'present',true,'verification',original);
 begin
  update lesson_attendance set deduct=true where session_id=original;
 exception when others then blocked:=true;
 end;
 if not blocked then raise exception 'Double deduction was accepted'; end if;
 if (select count(*) from lesson_attendance_history where session_id in (original,makeup))<>2 then raise exception 'Attendance history missing'; end if;
 if has_table_privilege('anon','lesson_attendance','SELECT') or has_function_privilege('anon','trainer_login_result(uuid,text,boolean,text)','EXECUTE') then raise exception 'Public access'; end if;
end $$;
select 'account lock, reset, session creation, makeup protection, audit, access checks passed' as verification;
rollback;
