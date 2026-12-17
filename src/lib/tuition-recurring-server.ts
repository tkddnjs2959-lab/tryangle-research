import 'server-only';
import { db } from '@/lib/supabase';
import { recurringTuitionDue, pairAnchors, privateAnchors } from '@/lib/tuition-recurring';
export async function getRecurringTuitionDue(studentId:string,kind:'pair'|'private',cycle:string,fallback:string|null){
 const [overrides,requests]=await Promise.all([
  db().from('tuition_due_overrides').select('cycle_on,due_on').eq('student_id',studentId).eq('kind',kind).lte('cycle_on',cycle).limit(10000),
  kind==='pair'
   ?db().from('coaching_monthly_registrations').select('service_month,deferral_status,deferral_requested_due_on').eq('student_id',studentId).eq('deferral_status','approved').lte('service_month',cycle).limit(10000)
   :db().from('private_tuition_deferrals').select('due_on,status,requested_due_on').eq('student_id',studentId).eq('status','approved').lte('due_on',cycle).limit(10000)
 ]);
 if(overrides.error||requests.error)throw new Error('납부 기준일을 조회하지 못했습니다.');
 const anchors=kind==='pair'?pairAnchors(overrides.data??[],(requests.data??[]) as Parameters<typeof pairAnchors>[1]):privateAnchors(overrides.data??[],(requests.data??[]) as Parameters<typeof privateAnchors>[1]);
 return recurringTuitionDue(cycle,fallback,anchors);
}
