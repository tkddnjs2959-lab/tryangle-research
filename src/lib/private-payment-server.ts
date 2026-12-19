import 'server-only';
import { db } from '@/lib/supabase';
import { privatePaymentSchedule, privateEffectiveDue } from '@/lib/private-payment-schedule';
export async function loadPrivatePaymentSchedule(studentId:string,first:string|null){
 const [p,s]=await Promise.all([
  db().from('lesson_packages').select('starts_on').eq('student_id',studentId).limit(10000),
  db().from('lesson_sessions').select('id,lesson_date,start_time').eq('student_id',studentId).limit(10000)
 ]);
 if(p.error||s.error)throw new Error('1:1 수업과 수강권을 조회하지 못했습니다.');
 const ids=(s.data??[]).map(x=>x.id);
 const a=ids.length?await db().from('lesson_attendance').select('session_id,status,deduct').in('session_id',ids).limit(10000):{data:[],error:null};
 if(a.error)throw new Error('출결을 조회하지 못했습니다.');
 const schedule=privatePaymentSchedule(first,p.data??[],s.data??[],new Map((a.data??[]).map(x=>[x.session_id,x])));
 if(!schedule.cycle)return {...schedule,effectiveDue:schedule.due};
 const [o,d]=await Promise.all([
  db().from('tuition_due_overrides').select('cycle_on,due_on').eq('student_id',studentId).eq('kind','private').in('cycle_on',[schedule.cycle,schedule.legacyCycle].filter((v):v is string=>Boolean(v))).limit(1),
  db().from('private_tuition_deferrals').select('due_on,requested_due_on,status').eq('student_id',studentId).in('due_on',[schedule.cycle,schedule.legacyCycle].filter((v):v is string=>Boolean(v))).limit(1)
 ]);
 if(o.error||d.error)throw new Error('납부일 설정을 조회하지 못했습니다.');
 return {...schedule,effectiveDue:privateEffectiveDue(schedule.cycle,schedule.due,o.data??[],d.data??[],schedule.legacyCycle)};
}
