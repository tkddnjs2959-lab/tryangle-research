import { db } from '@/lib/supabase';
import { privatePaymentSchedule, privateEffectiveDue } from '@/lib/private-payment-schedule';
import PrivateDeferralForm, { type PrivateDeferral } from './PrivateDeferralForm';
export default async function TrainerPrivateDeferrals({students}:{students:{id:string;name:string;lesson_plan:string|null;first_start_date:string|null}[]}){
 const list=students.filter(s=>['one_lead','one_team'].includes(s.lesson_plan??''));
 if(!list.length)return null;
 const ids=list.map(s=>s.id);
 const [p,d,o,s]=await Promise.all([
  db().from('lesson_packages').select('student_id,starts_on').in('student_id',ids).limit(10000),
  db().from('private_tuition_deferrals').select('id,student_id,due_on,requested_due_on,reason,status').in('student_id',ids).limit(10000),
  db().from('tuition_due_overrides').select('student_id,cycle_on,due_on').eq('kind','private').in('student_id',ids).limit(10000),
  db().from('lesson_sessions').select('id,student_id,lesson_date,start_time').in('student_id',ids).limit(10000)
 ]);
 if(p.error||d.error||o.error||s.error)throw new Error('1:1 수납 정보를 불러오지 못했습니다.');
 const sessionIds=(s.data??[]).map(x=>x.id);
 const a=sessionIds.length?await db().from('lesson_attendance').select('session_id,status,deduct').in('session_id',sessionIds).limit(10000):{data:[],error:null};
 if(a.error)throw new Error('출결을 불러오지 못했습니다.');
 const attendance=new Map((a.data??[]).map(x=>[x.session_id,x]));
 const records=(d.data??[]) as (PrivateDeferral&{student_id:string})[];
 return <section><h3>1:1 납부 연기 요청</h3>{list.map(student=>{
  const schedule=privatePaymentSchedule(student.first_start_date,(p.data??[]).filter(x=>x.student_id===student.id),(s.data??[]).filter(x=>x.student_id===student.id),attendance);
  const due=privateEffectiveDue(schedule.cycle,schedule.due,(o.data??[]).filter(x=>x.student_id===student.id),records.filter(x=>x.student_id===student.id),schedule.legacyCycle);
  return <details key={student.id}><summary>{student.name} · {due??'4회차 일정 미확인'}</summary><PrivateDeferralForm studentId={student.id} dueOn={schedule.cycle} record={records.find(x=>x.student_id===student.id&&(x.due_on===schedule.cycle||x.due_on===schedule.legacyCycle))}/></details>;
 })}</section>;
}
