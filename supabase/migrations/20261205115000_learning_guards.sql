create or replace function public.learning_class_guard() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 perform pg_advisory_xact_lock(hashtext(new.month::text));
 if exists(select 1 from learning_classes where month=new.month and id<>new.id and student_ids && new.student_ids) then raise exception '해당 월에 이미 반이 배정된 학생입니다.'; end if;
 if (select count(*) from coaching_students where id=any(new.student_ids))<>cardinality(new.student_ids) then raise exception '학생 정보를 확인해 주세요.'; end if;
 return new;
end $$;
drop trigger if exists learning_class_guard on public.learning_classes;
create trigger learning_class_guard before insert or update on public.learning_classes for each row execute function public.learning_class_guard();
revoke all on function public.learning_class_guard() from public,anon,authenticated;

create or replace function public.attendance_guard() returns trigger language plpgsql security invoker set search_path=public as $$
declare student uuid; original_student uuid;
begin
 select student_id into student from lesson_sessions where id=new.session_id;
 perform pg_advisory_xact_lock(hashtext(student::text));
 if new.makeup_for is not null then
   select student_id into original_student from lesson_sessions where id=new.makeup_for;
   if student<>original_student or not exists(select 1 from lesson_attendance where session_id=new.makeup_for and deduct=false) then raise exception '미차감으로 확정한 동일 학생 수업만 보강할 수 있습니다.'; end if;
 end if;
 if new.deduct is distinct from false and exists(select 1 from lesson_attendance where makeup_for=new.session_id) then raise exception '보강이 연결된 원래 수업은 미차감을 유지해야 합니다.'; end if;
 return new;
end $$;
drop trigger if exists attendance_guard on public.lesson_attendance;
create trigger attendance_guard before insert or update on public.lesson_attendance for each row execute function public.attendance_guard();
revoke all on function public.attendance_guard() from public,anon,authenticated;
