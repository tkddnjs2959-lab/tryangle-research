'use server';
import { friendly } from '@/lib/friendly-action';
import { currentAdminIdentity } from '@/lib/admin-auth';
import { db } from '@/lib/supabase';
import { uuid, validDate } from '@/lib/learning';
import { revalidatePath } from 'next/cache';

async function owner(){
 const identity=await currentAdminIdentity();
 if(identity?.role!=='owner')throw new Error('대표 계정 권한이 필요합니다.');
 return identity;
}
function refresh(){
 revalidatePath('/admin/operations/receipts');
 revalidatePath('/admin/operations/closing');
 revalidatePath('/trainer');
}
function key(form:FormData){
 const student=String(form.get('studentId')??''), kind=String(form.get('kind')??''), cycle=String(form.get('cycleOn')??'');
 if(!uuid(student)||!['pair','private'].includes(kind)||!validDate(cycle)||(kind==='pair'&&!cycle.endsWith('-01')))throw new Error('학생과 수납 주기를 확인해 주세요.');
 return {student_id:student,kind,cycle_on:cycle};
}
export const setTuitionDue = friendly(async (form: FormData) => {
 const me=await owner(), k=key(form), due=String(form.get('dueOn')??'');
 if(!validDate(due))throw new Error('납부 예정일을 확인해 주세요.');
 const student=await db().from('coaching_students').select('lesson_plan').eq('id',k.student_id).single();
 if(student.error||!(k.kind==='pair'?['pair_once','pair_twice']:['one_lead','one_team']).includes(student.data.lesson_plan))throw new Error('수강 구분을 확인해 주세요.');
 const r=await db().from('tuition_due_overrides').upsert({...k,due_on:due,updated_by:me.accountId,updated_at:new Date().toISOString()},{onConflict:'student_id,kind,cycle_on'});
 if(r.error)throw new Error('납부 예정일을 저장하지 못했습니다.');
 refresh();
});
export const resetTuitionDue = friendly(async (form: FormData) => {
 await owner();const k=key(form);
 const r=await db().from('tuition_due_overrides').delete().eq('student_id',k.student_id).eq('kind',k.kind).eq('cycle_on',k.cycle_on);
 if(r.error)throw new Error('예정일을 초기화하지 못했습니다.');
 refresh();
});
export const editPayment = friendly(async (form: FormData) => {
 await owner();
 const id=String(form.get('id')??''), kind=String(form.get('kind')??''), paid=String(form.get('paidOn')??''), amountText=String(form.get('amount')??''), amount=Number(amountText);
 const start=String(form.get('startsOn')??'');
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
 if(!uuid(id)||!['pair','private'].includes(kind)||!validDate(paid)||paid>today||!amountText||!Number.isSafeInteger(amount)||amount<0||amount>2147483647||(kind==='private'&&!validDate(start)))throw new Error('결제일, 시작일과 금액을 확인해 주세요.');
 const r=kind==='private'
  ?await db().from('lesson_packages').update({starts_on:start,paid_on:paid,amount}).eq('id',id).select('id').maybeSingle()
  :await db().from('coaching_monthly_registrations').update({paid_date:paid,tuition:amount,updated_at:new Date().toISOString()}).eq('id',id).not('paid_date','is',null).select('id').maybeSingle();
 if(r.error||!r.data)throw new Error('결제 기록을 수정하지 못했습니다. 중복 시작일도 확인해 주세요.');
 refresh();
});
export const deletePayment = friendly(async (form: FormData) => {
 await owner();const id=String(form.get('id')??''),kind=String(form.get('kind')??'');
 if(!uuid(id)||!['pair','private'].includes(kind))throw new Error('결제 기록을 확인해 주세요.');
 const r=kind==='private'
  ?await db().from('lesson_packages').delete().eq('id',id).select('id').maybeSingle()
  :await db().from('coaching_monthly_registrations').update({paid_date:null,updated_at:new Date().toISOString()}).eq('id',id).not('paid_date','is',null).select('id').maybeSingle();
 if(r.error||!r.data)throw new Error('결제 기록을 삭제하지 못했습니다.');
 refresh();
});
